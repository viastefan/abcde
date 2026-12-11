import { NextResponse } from "next/server";
import { findUserByLoginId, tempAccessExpired } from "@/lib/access";
import { createSessionToken, findUser, sessionCookieHeader, verifyPassword } from "@/lib/auth";
import { clientIp, rateLimitCheck, rateLimitHit } from "@/lib/ratelimit";

const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 12;

/**
 * Login mit E-Mail ODER Identifikationsnummer + Passwort.
 * Konten mit vorläufigem Zugang (vom Admin angelegt): Es gilt nur das
 * vorläufige Passwort (mit Ablauf); danach erzwingt die App die
 * Vergabe eines eigenen Passworts (mustSetPassword in der Antwort).
 *
 * Rate-Limit (Bündel 7): Gezählt werden nur FEHLgeschlagene Versuche
 * (Prüfen vorab, Zählen nur bei Misserfolg) — erfolgreiche Logins
 * verbrauchen kein Kontingent mehr; gebremst wird nur Passwort-Raten.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const identifier = String(body.identifier || body.email || "").trim();
  const limitKey = `login:${clientIp(req)}:${identifier.toLowerCase()}`;
  if (!(await rateLimitCheck(limitKey, LOGIN_MAX_FAILURES, LOGIN_WINDOW_MS))) {
    return NextResponse.json(
      { error: "Zu viele Versuche. Bitte in ein paar Minuten noch einmal versuchen." },
      { status: 429 },
    );
  }
  const fail = async (message: string) => {
    await rateLimitHit(limitKey, LOGIN_WINDOW_MS);
    return NextResponse.json({ error: message }, { status: 401 });
  };
  const cleanPassword = String(body.password || "").slice(0, 200);
  const user = identifier.includes("@")
    ? await findUser(identifier.toLowerCase())
    : identifier
      ? await findUserByLoginId(identifier)
      : null;
  if (!user) {
    return fail("Zugangsdaten stimmen nicht.");
  }

  if (user.mustSetPassword) {
    // Vorläufiger Zugang: nur das vorläufige Passwort, nur bis zum Ablauf.
    if (!user.tempPasswordHash) {
      return fail("Für dieses Konto ist kein Zugang offen — bitte deinen Admin um einen neuen Zugang.");
    }
    if (tempAccessExpired(user)) {
      return fail("Dein vorläufiges Passwort ist abgelaufen — bitte deinen Admin um einen neuen Zugang.");
    }
    if (!(await verifyPassword(cleanPassword, user.tempPasswordHash))) {
      return fail("Zugangsdaten stimmen nicht.");
    }
    const token = createSessionToken({ id: user.id, email: user.email, name: user.name, role: user.role, epoch: user.sessionEpoch || 0 });
    return NextResponse.json(
      { ok: true, mustSetPassword: true },
      { headers: { "Set-Cookie": sessionCookieHeader(token) } },
    );
  }

  if (!user.passwordHash || !(await verifyPassword(cleanPassword, user.passwordHash))) {
    return fail("Zugangsdaten stimmen nicht.");
  }
  const token = createSessionToken({ id: user.id, email: user.email, name: user.name, role: user.role, epoch: user.sessionEpoch || 0 });
  return NextResponse.json(
    { ok: true, mustSetPassword: false },
    { headers: { "Set-Cookie": sessionCookieHeader(token) } },
  );
}
