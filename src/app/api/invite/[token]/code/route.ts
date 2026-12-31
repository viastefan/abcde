import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { anstellungVon } from "@/lib/anstellung";
import { recordAudit } from "@/lib/audit";
import { findUser, saveUser } from "@/lib/auth";
import { companyById } from "@/lib/company";
import { checkInviteCode, dropInviteCode } from "@/lib/invite-code";
import { acceptInvite, inviteByToken } from "@/lib/invites";
import { sendWelcomeMail } from "@/lib/mail";
import { notifyUser } from "@/lib/notify";
import { otpDevEcho, requestLoginCode } from "@/lib/otp";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { createDeviceSession } from "@/lib/sessions";
import { sanitizeSource } from "@/lib/source";
import { inviteStatus, type StoredUser } from "@/lib/types";

/**
 * Einladung mit dem Code aus der Mail annehmen (Stefan, 26.12.2026).
 *
 * Die Einladungs-Mail nennt einen 6-stelligen Code. Hier eingegeben, beweist er die Adresse, an die die
 * Einladung ging: Das Konto wird angelegt, tritt der Firma bei und ist angemeldet, alles in einem Schritt.
 *
 * Gibt es zur Adresse schon ein Konto, meldet der Code dort niemanden an. Dann geht ein normaler
 * Anmelde-Code raus (5 Minuten gültig) und die Seite fragt nach diesem (`next: "login-code"`).
 * Regeln und Grenzen des Codes stehen in lib/invite-code.ts.
 */
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const code = String(body.code || "").replace(/\D/g, "");
  const name = String(body.name || "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (!/^\d{6}$/.test(code)) {
    return NextResponse.json({ error: "Bitte gib alle 6 Ziffern des Codes ein.", reason: "format" }, { status: 400 });
  }
  if (!(await rateLimitOk(`invite-code-ip:${clientIp(req)}`, 40, 10 * 60_000))) {
    return NextResponse.json({ error: "Zu viele Versuche. Bitte warte ein paar Minuten.", reason: "locked" }, { status: 429 });
  }

  const invite = await inviteByToken(token);
  const status = inviteStatus(invite);
  if (!invite || status === "notfound") {
    return NextResponse.json({ error: "Dieser Einladungslink ist unbekannt.", reason: "notfound" }, { status: 404 });
  }
  if (status !== "ok") {
    return NextResponse.json(
      { error: status === "expired" ? "Dieser Einladungslink ist abgelaufen." : "Dieser Einladungslink wurde widerrufen.", reason: status },
      { status: 410 },
    );
  }
  const email = (invite.invitedEmail || "").toLowerCase();
  const company = await companyById(invite.companyId);
  if (!email || !company) {
    return NextResponse.json({ error: "Für diese Einladung gibt es keinen Code. Tritt bitte mit deiner E-Mail-Adresse bei.", reason: "none" }, { status: 400 });
  }
  if (invite.usedBy.some((u) => u.email === email)) {
    return NextResponse.json({ error: "Diese Einladung ist schon angenommen. Melde dich einfach an.", reason: "used" }, { status: 409 });
  }

  const check = await checkInviteCode(invite, code);
  if (!check.ok) {
    const message =
      check.reason === "locked"
        ? "Der Code wurde zu oft eingegeben und gilt nicht mehr. Lass dir einfach einen neuen Code per Mail schicken."
        : check.reason === "none"
          ? "Der Code aus dieser Mail gilt nicht mehr. Lass dir einfach einen neuen Code per Mail schicken."
          : "Der Code stimmt nicht. Bitte prüfe die Ziffern in deiner Einladungs-Mail.";
    return NextResponse.json({ error: message, reason: check.reason }, { status: check.reason === "locked" ? 429 : 401 });
  }

  // Ab hier steht fest: Wer das schickt, liest das Postfach der eingeladenen Adresse.
  const existing = await findUser(email);
  if (existing) {
    // Bestehendes Konto: Der Einladungs-Code meldet nicht an. Ein frischer Anmelde-Code übernimmt.
    const sent = await requestLoginCode(email);
    if (!sent.ok) {
      return NextResponse.json(
        {
          error:
            sent.reason === "locked"
              ? "Für diese Adresse gibt es schon ein Konto. Gerade sind zu viele Versuche aufgelaufen, bitte warte etwa 10 Minuten und melde dich dann an."
              : "Für diese Adresse gibt es schon ein Konto. In der letzten Stunde gingen schon 5 Anmelde-Codes raus, der neueste gilt noch.",
          reason: "login-code",
          next: "login-code",
          email,
        },
        { status: 429 },
      );
    }
    return NextResponse.json({ next: "login-code", email, ...(otpDevEcho() && sent.devCode ? { devCode: sent.devCode } : {}) });
  }

  if (name.length < 2) {
    return NextResponse.json({ error: "Fast geschafft. Wie heißt du?", needName: true, reason: "name" }, { status: 422 });
  }

  // Konto anlegen wie bei der Anmeldung per Code (api/auth/code/verify); Rolle und Firma setzt acceptInvite.
  let user: StoredUser = {
    id: randomUUID(),
    name,
    email,
    role: "lead",
    source: sanitizeSource(body.source),
    createdAt: new Date().toISOString(),
  } satisfies StoredUser;
  await saveUser(user);
  void sendWelcomeMail(user.name, user.email);

  const result = await acceptInvite(user, token, body.source).catch(() => null);
  const fresh = await findUser(email);
  if (fresh) user = fresh;
  if (result?.ok && !result.alreadyMember) {
    const as = invite.role === "client" ? "als Auftraggeber" : invite.role === "admin" ? "als Admin" : "als Mitarbeiter";
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: company.ownerEmail,
      action: "company.join-link",
      summary: `${user.name} ist „${company.name}" mit dem Code aus der Einladungs-Mail beigetreten (${invite.role === "client" ? "Client" : invite.role === "admin" ? "Admin" : "Mitarbeiter"}).`,
    }).catch(() => undefined);
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "invite",
      title: "Neues Mitglied in deiner Firma",
      body: `${user.name} hat die Einladung angenommen und ist „${company.name}" beigetreten (${as}).`,
    }).catch(() => undefined);
  }
  await dropInviteCode(token);
  if (result?.ok) await anstellungVon(company.id, email).catch(() => null);

  user = { ...user, lastLoginAt: new Date().toISOString() };
  await saveUser(user);
  const { cookie } = await createDeviceSession(user, req.headers.get("user-agent"));
  return NextResponse.json({ ok: true, created: true, joined: Boolean(result?.ok) }, { headers: { "Set-Cookie": cookie } });
}
