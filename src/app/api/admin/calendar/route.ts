import { belongsTo } from "@/lib/workdata";
import { entriesAt, shiftsAt } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser, saveCompanyWorkdays } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { companyWorkdays, type Company, type ScheduleEntry, type Shift } from "@/lib/types";

const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;
const schedulePrefix = (email: string) => `tmax/schedule/${encodeURIComponent(email.toLowerCase())}/`;

function cleanDate(value: string | null): string | undefined {
  if (!value) return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

function dateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function ownCompany(): Promise<{ user: NonNullable<Awaited<ReturnType<typeof currentUser>>>; company: Company } | { error: NextResponse }> {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  if (user.role !== "lead") {
    return { error: NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 }) };
  }
  const me = await findUser(user.email);
  // companyOfUser statt nur companyOfOwner: hängt die Firma nur an der
  // companyId des Kontos (ältere Bestände), fand die alte Prüfung nichts
  // und der Kalender blieb komplett leer (Defekt 11.12.2026).
  const company = me ? await companyOfUser(me) : null;
  if (!company) {
    return { error: NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 }) };
  }
  return { user, company };
}

/**
 * Team-Kalender: geplante Einsätze + erfasste Schichten aller
 * Firmenmitglieder in einem Zeitraum (max. 62 Tage) — die Datengrundlage
 * für die Arbeitgeber-Hauptansicht. Arbeitstage der Firma inklusive.
 */
export async function GET(req: Request) {
  const ctx = await ownCompany();
  if ("error" in ctx) return ctx.error;
  const { user, company } = ctx;
  const params = new URL(req.url).searchParams;
  const today = new Date();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const from = cleanDate(params.get("from")) || dateStr(monday);
  const to = cleanDate(params.get("to")) || dateStr(sunday);
  if (to < from || (new Date(to).getTime() - new Date(from).getTime()) / 86400000 > 62) {
    return NextResponse.json({ error: "Bitte wähle einen gültigen Zeitraum (höchstens 62 Tage)." }, { status: 400 });
  }

  const me = await findUser(user.email);
  // Nur das Team, jede Person einmal: Auftraggeber stehen nicht im Plan, und ein eingeladener Admin sieht auch die Inhaberin.
  const owner = company.ownerEmail.toLowerCase() === user.email.toLowerCase() ? null : await findUser(company.ownerEmail);
  const people = new Map<string, { name: string; email: string; role: string }>();
  for (const u of [me, owner, ...(await companyMembers(company.id)).filter((m) => m.memberRole !== "client")]) {
    if (u && !people.has(u.email.toLowerCase())) people.set(u.email.toLowerCase(), { name: u.name, email: u.email, role: u.role });
  }

  // Alle Kräfte zugleich lesen: nacheinander dauerte der Plan bei jeder weiteren Person länger.
  const members = await Promise.all([...people.values()].map(async (u) => {
    const [plan, worked] = await Promise.all([entriesAt(company.id, u.email), shiftsAt(company.id, u.email)]);
    const entries = plan
      .filter((e) => e.date >= from && e.date <= to)
      .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))
      .map((e) => ({
        id: e.id,
        date: e.date,
        startTime: e.startTime,
        endTime: e.endTime,
        title: e.title,
        label: e.label,
        note: e.note,
        assignedBy: e.assignedBy,
        planId: e.planId,
        seriesId: e.seriesId,
        demandId: e.demandId,
        // Absage oder neue Zeit angefragt: das zeigt der Plan der Leitung in Gelb.
        request: e.request,
        via: e.via,
      }));
    const shifts = worked
      .filter((s) => {
        const key = dateStr(new Date(s.startAt));
        return key >= from && key <= to;
      })
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .map((s) => ({
        id: s.id,
        date: dateStr(new Date(s.startAt)),
        startAt: s.startAt,
        endAt: s.endAt,
        status: s.status,
        label: s.label,
      }));
    return { name: u.name, email: u.email, role: u.role, entries, shifts };
  }));
  members.sort((a, b) => a.name.localeCompare(b.name));
  return NextResponse.json({
    from,
    to,
    workdays: companyWorkdays(company),
    company: { id: company.id, name: company.name },
    me: user.email.toLowerCase(),
    members,
  });
}

/** Arbeitstage der Firma setzen (0 = Montag … 6 = Sonntag). */
export async function POST(req: Request) {
  const ctx = await ownCompany();
  if ("error" in ctx) return ctx.error;
  const { user, company } = ctx;
  const body = await req.json().catch(() => ({}));
  if (!Array.isArray(body.workdays)) {
    return NextResponse.json({ error: "Arbeitstage werden gebraucht." }, { status: 400 });
  }
  const updated = await saveCompanyWorkdays(company, body.workdays.map(Number));
  const labels = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: user.email,
    action: "company.workdays",
    summary: `Arbeitstage gesetzt: ${companyWorkdays(updated).map((d) => labels[d]).join(", ") || "keine"}`,
  });
  return NextResponse.json({ workdays: companyWorkdays(updated) });
}


/**
 * Einsatz verschieben (Kalender Drag & Drop / Resize): Konflikt-Check
 * über die harte Engine (Abwesenheit, Doppelbuchung, Ruhezeit,
 * Tages-/Wochen-Cap). Bei Blockern 409 — der Kalender springt zurück.
 */
export async function PATCH(req: Request) {
  const ctx = await ownCompany();
  if ("error" in ctx) return ctx.error;
  const { user, company } = ctx;
  const body = await req.json().catch(() => ({}));
  const dryRun = body.dryRun === true;
  const email = String(body.email || "").toLowerCase();
  const id = String(body.id || "");
  const date = cleanDate(body.date);
  const startTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(body.startTime || "")) ? String(body.startTime) : undefined;
  const endTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(body.endTime || "")) ? String(body.endTime) : undefined;
  if (!email || !id || !date || !startTime) {
    return NextResponse.json({ error: "Eintrag, Datum und Startzeit werden gebraucht." }, { status: 400 });
  }
  if (endTime === startTime) return NextResponse.json({ error: "Start und Ende sind gleich." }, { status: 400 });
  const { getJson, putJson } = await import("@/lib/store");
  const path = `${schedulePrefix(email)}${id}.json`;
  const entry = await getJson<ScheduleEntry>(path);
  if (!entry) return NextResponse.json({ error: "Eintrag nicht gefunden." }, { status: 404 });
  if (!(await belongsTo(company.id, email, entry))) return NextResponse.json({ error: "Einsatz nicht gefunden." }, { status: 404 });
  entry.companyId = company.id;

  const { entryConflicts, loadPeople, planningSettings } = await import("@/lib/assignment");
  const people = await loadPeople(company);
  const person = people.find((p) => p.user.email.toLowerCase() === email);
  // Nur Einsätze von Leuten der eigenen Firma (Sicherheits-Prüfung,
  // 13.12.2026): vorher wurde auch ohne Treffer geschrieben.
  if (!person) return NextResponse.json({ error: "Eintrag nicht gefunden." }, { status: 404 });
  const moved: ScheduleEntry = { ...entry, date, startTime, endTime: endTime || entry.endTime };
  {
    const conflicts = entryConflicts(
      { ...person, entries: person.entries.filter((e) => e.id !== id) },
      moved,
      planningSettings(company),
    );
    // Fehlende Verfügbarkeit blockiert nur die Auto-Einteilung — von Hand
    // darf der Admin mit Warnung einteilen (so sagt es die Meldung selbst).
    for (const c of conflicts) if (c.type === "availability") c.severity = "warn";
    const blocks = conflicts.filter((c) => c.severity === "block");
    // `confirmed`: die Leitung hat die Hinweise gesehen und will es trotzdem (Blatt „Einsatz ändern" am iPhone).
    if (blocks.length && body.confirmed !== true) {
      return NextResponse.json(
        { error: blocks.map((c) => c.message).join(" "), conflicts: blocks },
        { status: 409 },
      );
    }
    // Probelauf (Kalender, 13.12.2026): erst die Folgen zeigen —
    // Hinweise und wer benachrichtigt wird —, dann bestätigen lassen.
    const notifies = email !== user.email.toLowerCase();
    if (dryRun) {
      return NextResponse.json({
        ok: true,
        warnings: conflicts.filter((c) => c.severity !== "block").map((c) => c.message),
        notifies: notifies ? person.user.name : null,
      });
    }
  }
  await putJson(path, moved);
  const when = (e: ScheduleEntry) => `${e.date} · ${e.startTime}${e.endTime ? `–${e.endTime}` : ""} Uhr`;
  const { notifyUser } = await import("@/lib/notify");
  const { dayDe } = await import("@/lib/shift-request");
  const told = (e: ScheduleEntry) => `${dayDe(e.date)} · ${e.startTime}${e.endTime ? `–${e.endTime}` : ""} Uhr`;
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: email,
    action: "schedule.update",
    summary: `Einsatz verschoben: „${entry.title}" von ${when(entry)} auf ${when(moved)}`,
  });
  if (email !== user.email.toLowerCase()) {
    await notifyUser({
      userEmail: email,
      companyId: company.id,
      kind: "assignment",
      plan: { date: moved.date, startTime: moved.startTime, endTime: moved.endTime, place: moved.label || moved.title, title: moved.title, change: "geaendert" },
      ref: { type: "shift", id: moved.id, email },
      title: "Einsatz verschoben",
      body: `„${entry.title}": neu am ${told(moved)} (vorher ${told(entry)}) — geändert von ${user.name}.`,
    });
  }
  return NextResponse.json({ entry: moved });
}
