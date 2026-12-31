import { belongsTo } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { moveEntry, schedulePath } from "@/lib/planning";
import { currentUser } from "@/lib/session";
import { dayDe } from "@/lib/shift-request";
import { getJson } from "@/lib/store";
import type { ScheduleEntry } from "@/lib/types";

/**
 * Vertretung in einem Schritt: einen geplanten Einsatz von einer Person auf
 * eine andere übertragen (PlanD schlägt Vertretungen vor — hier geht es per
 * Tipp direkt, inkl. Eintrag im Verlauf).
 */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const entryId = String(body.entryId || "");
  const fromEmail = String(body.fromEmail || "").trim().toLowerCase();
  const toEmail = String(body.toEmail || "").trim().toLowerCase();
  if (!entryId || !fromEmail || !toEmail || fromEmail === toEmail) {
    return NextResponse.json({ error: "Einsatz, bisherige und neue Person werden gebraucht." }, { status: 400 });
  }
  // Nur das Team, dazu die Inhaberin (für eingeladene Admins). Auftraggeber übernehmen keine Einsätze.
  const owner = await findUser(company.ownerEmail);
  const people = [me, ...(owner ? [owner] : []), ...(await companyMembers(company.id)).filter((m) => m.memberRole !== "client")];
  const from = people.find((p) => p.email.toLowerCase() === fromEmail);
  const to = people.find((p) => p.email.toLowerCase() === toEmail);
  if (!from || !to) return NextResponse.json({ error: "Beide Personen müssen zur Firma gehören." }, { status: 403 });

  const entry = await getJson<ScheduleEntry>(schedulePath(fromEmail, entryId));
  if (!entry) return NextResponse.json({ error: "Einsatz nicht gefunden." }, { status: 404 });
  if (!(await belongsTo(company.id, fromEmail, entry))) return NextResponse.json({ error: "Einsatz nicht gefunden." }, { status: 404 });
  entry.companyId = company.id;
  const moved = await moveEntry(entry, toEmail);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: toEmail,
    action: "schedule.reassign",
    summary: `Vertretung: „${entry.title}" am ${entry.date} von ${from.name} an ${to.name} übertragen`,
  });
  await notifyUser({
    userEmail: toEmail,
    companyId: company.id,
    kind: "assignment",
    title: "Vertretung für dich",
    body: `„${entry.title}" am ${dayDe(entry.date)} · ${entry.startTime}${entry.endTime ? `–${entry.endTime}` : ""} Uhr — du übernimmst für ${from.name} (übertragen von ${me.name}).`,
  });
  if (fromEmail !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: fromEmail,
      companyId: company.id,
      kind: "assignment",
      title: "Einsatz übertragen",
      body: `„${entry.title}" am ${dayDe(entry.date)} übernimmt jetzt ${to.name} für dich (übertragen von ${me.name}).`,
    });
  }
  return NextResponse.json({ entry: moved });
}
