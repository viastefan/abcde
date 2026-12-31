import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser, saveUser } from "@/lib/auth";
import { sendWelcomeMail } from "@/lib/mail";
import { verifyLoginCode } from "@/lib/otp";
import { createDeviceSession } from "@/lib/sessions";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { sanitizeSource } from "@/lib/source";
import type { StoredUser } from "@/lib/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Registrierung im passwortlosen Zugang (Stefan, 11.12.2026):
 * Name + E-Mail + Einmal-Code (vorher über /api/auth/code/request
 * angefordert). Wer sich direkt registriert, ist Firmen-Inhaber
 * (Rolle „lead") — Mitarbeiter-/Kunden-Rollen entstehen per
 * Einladung. Kein Passwort mehr: Der Code beweist den Postfach-Zugriff.
 */
export async function POST(req: Request) {
  if (!(await rateLimitOk(`register:${clientIp(req)}`, 10, 10 * 60 * 1000))) {
    return NextResponse.json(
      { error: "Zu viele Versuche. Bitte in ein paar Minuten noch einmal versuchen." },
      { status: 429 },
    );
  }
  const { name, email, code, source } = await req.json().catch(() => ({}));
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanName = String(name || "").trim().slice(0, 80);
  const cleanCode = String(code || "").trim();
  if (!cleanName || cleanEmail.length > 254 || !EMAIL_RE.test(cleanEmail) || !/^\d{6}$/.test(cleanCode)) {
    return NextResponse.json(
      { error: "Bitte Name, gültige E-Mail und den 6-stelligen Code angeben." },
      { status: 400 },
    );
  }
  if (await findUser(cleanEmail)) {
    return NextResponse.json(
      { error: "Für diese E-Mail gibt es schon ein Konto — melde dich einfach per Code an." },
      { status: 409 },
    );
  }
  const check = await verifyLoginCode(cleanEmail, cleanCode);
  if (!check.ok) {
    return NextResponse.json(
      { error: "Code stimmt nicht oder ist abgelaufen — fordere einen neuen an." },
      { status: 401 },
    );
  }
  const user: StoredUser = {
    id: randomUUID(),
    name: cleanName,
    email: cleanEmail,
    role: "lead",
    source: sanitizeSource(source),
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
  };
  await saveUser(user);
  void sendWelcomeMail(user.name, user.email);
  const { cookie } = await createDeviceSession(user, req.headers.get("user-agent"));
  return NextResponse.json({ ok: true }, { headers: { "Set-Cookie": cookie } });
}
