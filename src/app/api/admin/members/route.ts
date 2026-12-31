import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser, saveUser } from "@/lib/auth";
import { adminCompanyOf, findMember, markRemoved, wasRemoved } from "@/lib/company";
import { sendMemberInviteMail } from "@/lib/mail";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import type { StoredUser } from "@/lib/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Mitarbeiter-Zugang (passwortlos, seit dem Code-Login):
 *   POST  — Mitarbeiter mit Name + E-Mail anlegen: Konto entsteht sofort
 *           (Status „ausstehend", bis zur ersten Anmeldung); EINE
 *           Einladungs-Mail geht raus. Es gibt KEINE Zugangsdaten —
 *           die Anmeldung läuft über die E-Mail selbst (Code-Login).
 *   PATCH — Einladung erneut senden (action „resetAccess" aus
 *           Kompatibilität): neue Einladungs-Mail, mehr nicht.
 * Beides nur für den Firmen-Inhaber, beides im Audit-Log.
 */

async function gate() {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  if (user.role !== "lead") return { error: NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 }) };
  const me = await findUser(user.email);
  const company = me ? await adminCompanyOf(me) : null;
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
  // Aus der Objekt-Akte eingeladen: nur Objekte, die es in der Firma gibt.
  const wanted = String(body.site || "").trim().toLowerCase();
  const site = wanted ? (company.sites || []).find((s) => s.name.trim().toLowerCase() === wanted)?.name : undefined;
  const existing = await findUser(email);
  if (existing) {
    return NextResponse.json(
      {
        error:
          (await findMember(email, company.id))
            ? "Diese Person ist schon Mitglied deiner Firma — nutze „Neu senden“. "
            : "Diese Person hat schon ein Stundello-Konto. Lade sie per Link ein, dann kommt deine Firma als weiterer Arbeitgeber dazu.",
      },
      { status: 409 },
    );
  }
  const member: StoredUser = {
    id: randomUUID(),
    name,
    email,
    role: "solo",
    companyId: company.id,
    memberRole: "worker",
    invitedAt: new Date().toISOString(),
    ...(site ? { invitedSite: site } : {}),
    createdAt: new Date().toISOString(),
  };
  await saveUser(member);
  // Die Leitung holt die Adresse ausdrücklich zurück: eine frühere Sperre nach dem Entfernen entfällt.
  if (wasRemoved(company, email)) await markRemoved(company, email, false);
  const mailSent = await sendMemberInviteMail({
    to: email,
    name,
    companyName: company.name,
  }).catch(() => false);
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: email,
    action: "member.create",
    summary: `Mitarbeiter angelegt: ${name} (${email}) — Einladung per Mail${mailSent ? " gesendet" : " ausstehend (kein Schlüssel)"}; Anmeldung per E-Mail-Code`,
  });
  return NextResponse.json(
    {
      member: { name, email },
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
    return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  }
  const email = String(body.email || "").trim().toLowerCase();
  const member = email ? await findMember(email, company.id) : null;
  if (!member) {
    return NextResponse.json({ error: "Mitglied nicht gefunden." }, { status: 404 });
  }
  // Einladung erneut senden. Alt-Daten aus der Passwort-Zeit
  // (vorläufige Zugänge) werden dabei endgültig bereinigt.
  member.mustSetPassword = false;
  member.tempPasswordHash = undefined;
  member.tempPasswordExpiresAt = undefined;
  member.invitedAt = new Date().toISOString();
  await saveUser(member);
  const mailSent = await sendMemberInviteMail({
    to: member.email,
    name: member.name,
    companyName: company.name,
  }).catch(() => false);
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: member.email,
    action: "member.inviteResent",
    summary: `Einladung erneut gesendet an ${member.name} (${member.email})${mailSent ? "" : " — Mail-Versand ausstehend (kein Schlüssel)"}; Anmeldung per E-Mail-Code`,
  });
  await notifyUser({
    userEmail: member.email,
    companyId: company.id,
    kind: "invite",
    title: "Deine Einladung ist da",
    body: `Dein Admin hat dir die Einladung erneut gesendet. Melde dich einfach mit deiner E-Mail an — der Code kommt per Mail.`,
  });
  return NextResponse.json({
    member: { name: member.name, email: member.email },
    mailSent,
  });
}
