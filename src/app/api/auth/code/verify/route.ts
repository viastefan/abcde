import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser, saveUser } from "@/lib/auth";
import { gemerkterGutschein } from "@/lib/gutschein";
import { companyById } from "@/lib/company";
import { dropInviteCode, openInviteByCode } from "@/lib/invite-code";
import { acceptInvite } from "@/lib/invites";
import { announceJoin, announceWelcome } from "@/lib/join-news";
import { KONTAKT_MAIL } from "@/lib/kontakt";
import { verifyLoginCode } from "@/lib/otp";
import { clientIp, rateLimitCheck, rateLimitHit } from "@/lib/ratelimit";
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
  // Bremse gegen das Durchprobieren von Codes (22.12.2026): Die Prüfung hatte keine eigene Grenze und verließ sich
  // allein auf den Versuchszähler im Code-Datensatz. Jetzt: 8 Fehlversuche je Adresse des Kontos und 30 je Absender in 10 Minuten.
  const ip = clientIp(req);
  if (!(await rateLimitCheck(`otp-verify:${email}`, 8, 10 * 60_000)) || !(await rateLimitCheck(`otp-verify-ip:${ip}`, 30, 10 * 60_000))) {
    return NextResponse.json({ error: "Zu viele Versuche. Bitte warte ein paar Minuten und fordere dann einen neuen Code an.", reason: "locked" }, { status: 429 });
  }
  const existing = await findUser(email);
  let check = await verifyLoginCode(email, code, { keep: !existing && !name });
  // Neu hier und den Code aus der Einladungs-Mail statt den aus der Anmelde-Mail getippt (M15, 31.12.2026): er beweist dasselbe Postfach,
  // also gilt er, und die Einladung wird gleich mit angenommen. Ein bestehendes Konto meldet er nie an (lib/invite-code).
  let inviteToken = body.inviteToken ? String(body.inviteToken) : "";
  if (!check.ok && (check.reason === "wrong" || check.reason === "none")) {
    const hit = await openInviteByCode(email, code).catch(() => null);
    if (hit?.ok && !existing) { check = { ok: true }; inviteToken = hit.token; }
    else if (hit?.ok) return NextResponse.json({ error: "Das ist der Code aus deiner Einladung. Zum Anmelden nimm den Code aus der Mail „Dein Anmelde-Code“.", reason: "invite-code" }, { status: 401 });
  }
  if (!check.ok) {
    if (check.reason === "wrong") await Promise.all([rateLimitHit(`otp-verify:${email}`, 10 * 60_000), rateLimitHit(`otp-verify-ip:${ip}`, 10 * 60_000)]);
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

  if (existing?.blockedAt) return NextResponse.json({ error: `Dieses Konto ist gesperrt. Schreib uns an ${KONTAKT_MAIL}.`, reason: "blocked" }, { status: 403 });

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
  if (inviteToken) {
    const result = await acceptInvite(user, inviteToken, body.source).catch(() => null);
    if (result) {
      if (result.ok && user.email === email) await dropInviteCode(inviteToken);
      const fresh = await findUser(email);
      if (fresh) user = fresh;
    }
  }

  // Vom Admin angelegt und zum ersten Mal da: zählt als angenommene Einladung.
  if (existing && !existing.lastLoginAt && existing.invitedAt && existing.companyId && !inviteToken) {
    const company = await companyById(existing.companyId);
    if (company) await announceJoin(company, user, { site: existing.invitedSite });
  }
  if (created && !user.companyId) await announceWelcome(user);

  // Zugangs-Stand pflegen: erste Anmeldung macht das Konto „aktiv".
  const gutschein = await gemerkterGutschein(user);
  user = { ...user, ...(gutschein ? { gutschein } : {}), lastLoginAt: new Date().toISOString() };
  await saveUser(user);

  const { cookie } = await createDeviceSession(user, req.headers.get("user-agent"));
  return NextResponse.json(
    { ok: true, created },
    { headers: { "Set-Cookie": cookie } },
  );
}
