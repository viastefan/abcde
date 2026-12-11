import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { createSessionToken, findUser, hashPassword, saveUser, sessionCookieHeader } from "@/lib/auth";
import { sendWelcomeMail } from "@/lib/mail";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { sanitizeSource } from "@/lib/source";
import type { StoredUser } from "@/lib/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(req: Request) {
  if (!(await rateLimitOk(`register:${clientIp(req)}`, 10, 10 * 60 * 1000))) {
    return NextResponse.json(
      { error: "Zu viele Versuche. Bitte in ein paar Minuten noch einmal versuchen." },
      { status: 429 },
    );
  }
  const { name, email, password, source } = await req.json().catch(() => ({}));
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanName = String(name || "").trim().slice(0, 80);
  const cleanPassword = String(password || "");
  if (!cleanName || cleanEmail.length > 254 || !EMAIL_RE.test(cleanEmail) || cleanPassword.length < 8 || cleanPassword.length > 200) {
    return NextResponse.json(
      { error: "Bitte Name, gültige E-Mail und ein Passwort mit mindestens 8 Zeichen angeben." },
      { status: 400 },
    );
  }
  if (await findUser(cleanEmail)) {
    return NextResponse.json({ error: "Für diese E-Mail gibt es schon ein Konto." }, { status: 409 });
  }
  const user: StoredUser = {
    id: randomUUID(),
    name: cleanName,
    email: cleanEmail,
    passwordHash: await hashPassword(cleanPassword),
    // Keine Rollen-Auswahl mehr: Wer sich direkt registriert, ist immer
    // Firmen-Inhaber (Admin) und legt seine eigene Firma an. Mitarbeiter-
    // und Client-Rollen entstehen ausschließlich per Einladung (Link/Code/
    // Mail) — der Beitritt weist die Rolle automatisch zu und stuft das
    // Konto dafür auf „solo" zurück (lib/company.joinCompany / acceptInvite).
    role: "lead",
    // Herkunft des ersten Besuchs (Lead-Messung) — bereinigt, darf fehlen.
    source: sanitizeSource(source),
    createdAt: new Date().toISOString(),
  };
  await saveUser(user);
  void sendWelcomeMail(user.name, user.email);
  const token = createSessionToken({ id: user.id, email: user.email, name: user.name, role: user.role, epoch: user.sessionEpoch || 0 });
  return NextResponse.json(
    { ok: true },
    { headers: { "Set-Cookie": sessionCookieHeader(token) } },
  );
}
