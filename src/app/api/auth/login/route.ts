import { NextResponse } from "next/server";
import { findUserByLoginId, tempAccessExpired } from "@/lib/access";
import { createSessionToken, findUser, sessionCookieHeader, verifyPassword } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/ratelimit";

/**
 * Login mit E-Mail ODER Identifikationsnummer + Passwort.
 * Konten mit vorläufigem Zugang (vom Admin angelegt): Es gilt nur das
 * vorläufige Passwort (mit Ablauf); danach erzwingt die App die
 * Vergabe eines eigenen Passworts (mustSetPassword in der Antwort).
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const identifier = String(body.identifier || body.email || "").trim();
  // Bremse gegen Passwort-Raten: pro IP + Konto gedeckelt.
  if (!rateLimit(`login:${clientIp(req)}:${identifier.toLowerCase()}`, 12, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Zu viele Versuche. Bitte in ein paar Minuten noch einmal versuchen." },
      { status: 429 },
    );
  }
  const cleanPassword = String(body.password || "").slice(0, 200);
  const user = identifier.includes("@")
    ? await findUser(identifier.toLowerCase())
    : identifier
      ? await findUserByLoginId(identifier)
      : null;
  if (!user) {
    return NextResponse.json({ error: "Zugangsdaten stimmen nicht." }, { status: 401 });
  }

  if (user.mustSetPassword) {
    // Vorläufiger Zugang: nur das vorläufige Passwort, nur bis zum Ablauf.
    if (!user.tempPasswordHash) {
      return NextResponse.json(
        { error: "Für dieses Konto ist kein Zugang offen — bitte deinen Admin um einen neuen Zugang." },
        { status: 401 },
      );
    }
    if (tempAccessExpired(user)) {
      return NextResponse.json(
        { error: "Dein vorläufiges Passwort ist abgelaufen — bitte deinen Admin um einen neuen Zugang." },
        { status: 401 },
      );
    }
    if (!(await verifyPassword(cleanPassword, user.tempPasswordHash))) {
      return NextResponse.json({ error: "Zugangsdaten stimmen nicht." }, { status: 401 });
    }
    const token = createSessionToken({ id: user.id, email: user.email, name: user.name, role: user.role });
    return NextResponse.json(
      { ok: true, mustSetPassword: true },
      { headers: { "Set-Cookie": sessionCookieHeader(token) } },
    );
  }

  if (!user.passwordHash || !(await verifyPassword(cleanPassword, user.passwordHash))) {
    return NextResponse.json({ error: "Zugangsdaten stimmen nicht." }, { status: 401 });
  }
  const token = createSessionToken({ id: user.id, email: user.email, name: user.name, role: user.role });
  return NextResponse.json(
    { ok: true, mustSetPassword: false },
    { headers: { "Set-Cookie": sessionCookieHeader(token) } },
  );
}
