import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser, saveUser } from "@/lib/auth";
import { chooseEmployer, companyMembers, companyOfOwner, mergeCompany } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";

/**
 * Admin-Übernahme (Stefan, 13.12.2026): Der Inhaber übergibt die
 * Admin-Rolle an ein Mitglied. Firma, Daten, Objekte, Tarif und alle
 * Konten bleiben, wie sie sind — nur wer Inhaber ist, wechselt. Der
 * bisherige Inhaber bleibt mit demselben Konto als Mitarbeiter im Team.
 * Bestätigt wird durch Eintippen des Firmennamens.
 */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfOwner(me.email);
  if (!company) return NextResponse.json({ error: "Nur der Inhaber kann die Admin-Rolle übergeben." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { email?: unknown; confirmName?: unknown };
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const confirmName = typeof body.confirmName === "string" ? body.confirmName.trim() : "";
  if (!email) return NextResponse.json({ error: "Bitte eine Person wählen." }, { status: 400 });
  if (confirmName.toLowerCase() !== company.name.trim().toLowerCase()) {
    return NextResponse.json({ error: "Der Firmenname stimmt nicht." }, { status: 400 });
  }
  if (email === me.email.toLowerCase()) return NextResponse.json({ error: "Du bist bereits Admin." }, { status: 400 });

  const members = await companyMembers(company.id);
  const target = members.find((m) => m.email.toLowerCase() === email);
  if (!target) return NextResponse.json({ error: "Diese Person ist nicht in deinem Team." }, { status: 400 });
  if ((target.memberRole || "worker") === "client") {
    return NextResponse.json({ error: "Kunden können nicht Admin werden." }, { status: 400 });
  }
  if (await companyOfOwner(target.email)) {
    return NextResponse.json({ error: "Diese Person führt bereits eine eigene Firma." }, { status: 400 });
  }


  // Arbeitet die Person gerade bei einem anderen Arbeitgeber, zuerst hierher wechseln.
  const storedTarget = (await findUser(target.email)) || target;
  const freshTarget = (await chooseEmployer(storedTarget, company.id)) || storedTarget;
  const storedMe = (await findUser(me.email)) || me;
  const freshMe = (await chooseEmployer(storedMe, company.id)) || storedMe;

  // 1) Firma: neuer Inhaber.
  await mergeCompany(company, { ...company, ownerEmail: target.email.toLowerCase() });

  // 2) Neuer Admin: Inhaber-Rolle, keine Mitglieds-Zuordnung mehr
  //    (Inhaber werden über ownerEmail gefunden, sonst stünde er doppelt).
  freshTarget.role = "lead";
  delete freshTarget.companyId;
  delete freshTarget.memberRole;
  await saveUser(freshTarget);

  // 3) Bisheriger Inhaber: selbes Konto, ab jetzt Mitarbeiter im Team.
  freshMe.role = "solo";
  freshMe.companyId = company.id;
  freshMe.memberRole = "worker";
  await saveUser(freshMe);

  await recordAudit({
    companyId: company.id,
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: freshTarget.email,
    action: "company.owner-transfer",
    summary: `${me.name} hat die Admin-Rolle von „${company.name}“ an ${freshTarget.name} übergeben.`,
  }).catch(() => undefined);
  await notifyUser({
    userEmail: freshTarget.email,
    companyId: company.id,
    kind: "invite",
    title: "Du bist jetzt Admin",
    body: `${me.name} hat dir die Admin-Rolle von „${company.name}“ übergeben. Firma, Team und Daten bleiben wie sie sind.`,
    mail: true,
  }).catch(() => undefined);

  return NextResponse.json({ ok: true, newOwner: { name: freshTarget.name, email: freshTarget.email } });
}
