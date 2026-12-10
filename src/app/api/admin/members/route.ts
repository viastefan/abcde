import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { issueTempAccess } from "@/lib/access";
import { recordAudit } from "@/lib/audit";
import { findUser, saveUser } from "@/lib/auth";
import { companyOfOwner } from "@/lib/company";
import { sendAccessMail } from "@/lib/mail";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import type { StoredUser } from "@/lib/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Mitarbeiter-Zugang (Bündel 3, Pland-Muster):
 *   POST  — Mitarbeiter mit Name + E-Mail anlegen: Konto entsteht sofort
 *           (Status „ausstehend") mit Identifikationsnummer + vorläufigem
 *           Passwort; EINE Zugangs-Mail geht raus; die Zugangsdaten stehen
 *           EINMAL in der Antwort (Admin kann sie auch persönlich geben).
 *   PATCH — Zugang erneut senden / zurücksetzen: neues vorläufiges
 *           Passwort (das alte ist sofort ungültig), neue Mail.
 * Beides nur für den Firmen-Inhaber, beides im Audit-Log.
 */

async function gate() {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 }) };
  if (user.role !== "lead") return { error: NextResponse.json({ error: "Nur für Admins." }, { status: 403 }) };
  const me = await findUser(user.email);
  const company = me ? await companyOfOwner(me.email) : null;
  if (!company) return { error: NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 }) };
  return { user, me: me!, company };
}

export async function POST(req: Request) {
  const ctx = await gate();
  if ("error" in ctx) return ctx.error;
  const { user, company } = ctx;
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim().slice(0, 80);
  const email = String(body.email || "").trim().toLowerCase();
  if (!name || email.length > 254 || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Name und gültige E-Mail werden gebraucht." }, { status: 400 });
  }
  const existing = await findUser(email);
  if (existing) {
    return NextResponse.json(
      {
        error:
          existing.companyId === company.id
            ? "Diese Person ist schon Mitglied deiner Firma — nutze „Zugang erneut senden“."
            : "Für diese E-Mail gibt es schon ein Konto (andere Firma oder eigenes) — ein zweites lässt sich nicht anlegen.",
      },
      { status: 409 },
    );
  }
  const member: StoredUser = {
    id: randomUUID(),
    name,
    email,
    passwordHash: "", // kein eigenes Passwort — nur der vorläufige Zugang
    role: "solo",
    companyId: company.id,
    memberRole: "worker",
    createdAt: new Date().toISOString(),
  };
  await saveUser(member);
  const access = await issueTempAccess(member);
  const mailSent = await sendAccessMail({
    to: email,
    name,
    companyName: company.name,
    loginId: access.loginId,
    tempPassword: access.tempPassword,
    expiresAt: access.expiresAt,
  }).catch(() => false);
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: email,
    action: "member.create",
    summary: `Mitarbeiter angelegt: ${name} (${email}) — Zugang mit ID ${access.loginId}, vorläufiges Passwort bis ${access.expiresAt.slice(0, 10)}${mailSent ? ", Mail gesendet" : ", Mail-Versand ausstehend (kein Schlüssel)"}`,
  });
  return NextResponse.json(
    {
      member: { name, email, loginId: access.loginId, tempPassword: access.tempPassword, expiresAt: access.expiresAt },
      mailSent,
    },
    { status: 201 },
  );
}

export async function PATCH(req: Request) {
  const ctx = await gate();
  if ("error" in ctx) return ctx.error;
  const { user, company } = ctx;
  const body = await req.json().catch(() => ({}));
  if (String(body.action || "") !== "resetAccess") {
    return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
  }
  const email = String(body.email || "").trim().toLowerCase();
  const member = email ? await findUser(email) : null;
  if (!member || member.companyId !== company.id) {
    return NextResponse.json({ error: "Mitglied nicht gefunden." }, { status: 404 });
  }
  // Zurücksetzen: eigenes Passwort löschen, neuer vorläufiger Zugang.
  member.passwordHash = "";
  await saveUser(member);
  const access = await issueTempAccess(member);
  const mailSent = await sendAccessMail({
    to: member.email,
    name: member.name,
    companyName: company.name,
    loginId: access.loginId,
    tempPassword: access.tempPassword,
    expiresAt: access.expiresAt,
  }).catch(() => false);
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: member.email,
    action: "member.accessReset",
    summary: `Zugang zurückgesetzt für ${member.name} (${member.email}) — neue ID ${access.loginId}, vorläufiges Passwort bis ${access.expiresAt.slice(0, 10)}${mailSent ? ", Mail gesendet" : ", Mail-Versand ausstehend (kein Schlüssel)"}`,
  });
  await notifyUser({
    userEmail: member.email,
    companyId: company.id,
    kind: "invite",
    title: "Dein Zugang wurde zurückgesetzt",
    body: `Dein Admin hat deinen Zugang zurückgesetzt. Deine neue Identifikationsnummer steht in der Zugangs-Mail; das vorläufige Passwort gilt 7 Tage.`,
  });
  return NextResponse.json({
    member: { name: member.name, email: member.email, loginId: access.loginId, tempPassword: access.tempPassword, expiresAt: access.expiresAt },
    mailSent,
  });
}
