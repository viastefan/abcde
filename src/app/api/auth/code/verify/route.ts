import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser, saveUser } from "@/lib/auth";
import { companyById } from "@/lib/company";
import { acceptInvite } from "@/lib/invites";
import { announceJoin, announceWelcome } from "@/lib/join-news";
import { verifyLoginCode } from "@/lib/otp";
import { createDeviceSession } from "@/lib/sessions";
import { sendWelcomeMail } from "@/lib/mail";
import { sanitizeSource } from "@/lib/source";
import type { StoredUser } from "@/lib/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Code prüfen + anmelden (passwortlos): Bestehendes Konto → Sitzung.
 * Neues Konto → mit Name anlegen (Rolle „lead" wie bisher bei der
 * Direkt-Registrierung; Mitarbeiter-/Kunden-Rollen entstehen per
 * Einladung). Mit inviteToken wird die Einladung im selben Schritt
 * angenommen. Jede Anmeldung erzeugt eine Geräte-Sitzung (lib/sessions).
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const code = String(body.code || "").trim();
  const name = String(body.name || "").trim().slice(0, 80);
  if (email.length > 254 || !EMAIL_RE.test(email) || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ error: "Bitte gib alle 6 Ziffern des Codes ein.", reason: "format" }, { status: 400 });
  }
  const existing = await findUser(email);
  const check = await verifyLoginCode(email, code, { keep: !existing && !name });
  if (!check.ok) {
    const message =
      check.reason === "expired"
        ? "Der Code ist nach 5 Minuten abgelaufen. Fordere einfach einen neuen an."
        : check.reason === "locked"
          ? "Zu viele Versuche — bitte warte etwa 10 Minuten und fordere dann einen neuen Code an."
          : check.reason === "none"
            ? "Für diese E-Mail-Adresse liegt kein gültiger Code mehr vor — fordere einfach einen neuen an."
            : `Dieser Code stimmt nicht — bitte prüfe die Eingabe und versuch es noch einmal.${check.attemptsLeft ? ` Noch ${check.attemptsLeft} ${check.attemptsLeft === 1 ? "Versuch" : "Versuche"}.` : ""}`;
    return NextResponse.json({ error: message, reason: check.reason }, { status: 401 });
  }

  let user: StoredUser;
  let created = false;
  if (!existing) {
    if (!name) {
      return NextResponse.json(
        { error: "Fast geschafft — wie heißt du? Name angeben, dann geht es weiter.", needName: true, reason: "name" },
        { status: 422 },
      );
    }
    user = {
      id: randomUUID(),
      name,
      email,
      role: "lead",
      source: sanitizeSource(body.source),
      createdAt: new Date().toISOString(),
    } satisfies StoredUser;
    await saveUser(user);
    created = true;
    void sendWelcomeMail(user.name, user.email);
  } else {
    user = existing;
  }

  // Einladung im selben Schritt annehmen (Rolle/Mitgliedschaft setzt
  // acceptInvite; danach den frischen Stand für die Sitzung lesen).
  if (body.inviteToken) {
    const result = await acceptInvite(user, String(body.inviteToken), body.source).catch(() => null);
    if (result) {
      const fresh = await findUser(email);
      if (fresh) user = fresh;
    }
  }

  // Vom Admin angelegt und zum ersten Mal da: zählt als angenommene Einladung.
  if (existing && !existing.lastLoginAt && existing.invitedAt && existing.companyId && !body.inviteToken) {
    const company = await companyById(existing.companyId);
    if (company) await announceJoin(company, user);
  }
  if (created && !user.companyId) await announceWelcome(user);

  // Zugangs-Stand pflegen: erste Anmeldung macht das Konto „aktiv".
  user = { ...user, lastLoginAt: new Date().toISOString() };
  await saveUser(user);

  const { cookie } = await createDeviceSession(user, req.headers.get("user-agent"));
  return NextResponse.json(
    { ok: true, created },
    { headers: { "Set-Cookie": cookie } },
  );
}
