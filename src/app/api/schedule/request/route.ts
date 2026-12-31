import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { ausfallPath, siteOf, type AusfallRecord } from "@/lib/ausfall";
import { findUser } from "@/lib/auth";
import { adminCompanyOf } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { schedulePath } from "@/lib/planning";
import { currentUser } from "@/lib/session";
import { absenceOn, askLead, createAbsence, dayDe, employerOf, leadsOf, plannedByLead, readEntry, timeRange } from "@/lib/shift-request";
import { deleteJson, putJson } from "@/lib/store";
import type { ScheduleEntry, ShiftRequest } from "@/lib/types";
import { belongsTo } from "@/lib/workdata";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const todayBerlin = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Die Person zu ihrem Einsatz: { id, kind: krank | absage | verschieben | frage | zurueckziehen, … } */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return fail("Bitte melde dich neu an.", 401);
  const body = await req.json().catch(() => ({}));
  const found = await readEntry(session.email, String(body.id || ""));
  if (!found) return fail("Diesen Einsatz gibt es nicht mehr.", 404);
  const { entry, person: me } = found;
  const company = await employerOf(me, entry);
  const kind = String(body.kind || "");
  const note = text(body.note, 500);
  const place = entry.label || entry.title;
  const today = todayBerlin();
  const own = !plannedByLead(entry);
  const save = (e: ScheduleEntry) => putJson(schedulePath(me.email, e.id), e);

  if (kind === "zurueckziehen") {
    if (entry.request?.status !== "offen") return fail("Es gibt keine offene Anfrage.");
    const { request: _gone, ...rest } = entry;
    void _gone;
    await save(rest);
    return NextResponse.json({ ok: true, entry: rest });
  }

  if (kind === "frage") {
    if (!company) return fail("Zu diesem Einsatz gibt es keine Firma.");
    if (!note) return fail("Schreib kurz, was du wissen möchtest.");
    if (company.ownerEmail === me.email.toLowerCase()) return fail("Das ist deine eigene Firma.");
    await askLead({ me, company, entry, text: note });
    return NextResponse.json({ ok: true, message: "Gesendet. Die Antwort kommt in den Chat." });
  }

  if (entry.date < today) return fail("Dieser Einsatz ist schon vorbei.");

  if (kind === "krank") {
    if (!company) return fail("Krank melden läuft über deine Firma.");
    const to = typeof body.to === "string" && DATE.test(body.to) && body.to >= entry.date ? body.to : entry.date;
    if (await absenceOn(company.id, me.email, entry.date)) return fail("Für diesen Tag bist du schon abgemeldet.", 409);
    const absence = await createAbsence({ me, company, kind: "krank", from: entry.date, to, note });
    return NextResponse.json({ ok: true, absence, message: "Gute Besserung. Deine Leitung weiß Bescheid." }, { status: 201 });
  }

  if (kind === "absage") {
    if (own) {
      await deleteJson(schedulePath(me.email, entry.id));
      return NextResponse.json({ ok: true, deleted: true, message: "Einsatz gelöscht." });
    }
  } else if (kind === "verschieben") {
    const date = String(body.date || "");
    const startTime = String(body.startTime || "");
    const endTime = TIME.test(String(body.endTime || "")) ? String(body.endTime) : undefined;
    if (!DATE.test(date) || !TIME.test(startTime)) return fail("Bitte Tag und Startzeit wählen.");
    if (date < today) return fail("Der neue Tag liegt in der Vergangenheit.");
    if (endTime && endTime === startTime) return fail("Start und Ende sind gleich.");
    if (date === entry.date && startTime === entry.startTime && (endTime || entry.endTime) === entry.endTime) return fail("Das ist die jetzige Zeit.");
    if (own) {
      const moved = { ...entry, date, startTime, endTime: endTime || entry.endTime };
      await save(moved);
      return NextResponse.json({ ok: true, entry: moved, message: "Verschoben." });
    }
  } else return fail("Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal.");

  if (!company) return fail("Zu diesem Einsatz gibt es keine Firma.");
  const request: ShiftRequest = {
    id: randomUUID(),
    kind: kind === "absage" ? "absage" : "verschieben",
    note: note || undefined,
    ...(kind === "verschieben" ? { date: String(body.date), startTime: String(body.startTime), endTime: TIME.test(String(body.endTime || "")) ? String(body.endTime) : entry.endTime } : {}),
    status: "offen",
    createdAt: new Date().toISOString(),
  };
  const updated: ScheduleEntry = { ...entry, companyId: company.id, request };
  await save(updated);
  const wish = request.kind === "absage" ? "möchte absagen" : `möchte auf ${dayDe(request.date!)}, ${timeRange({ startTime: request.startTime!, endTime: request.endTime })} verschieben`;
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, action: "schedule.request", summary: `${me.name} ${wish}: „${place}" am ${entry.date}` }).catch(() => undefined);
  for (const lead of await leadsOf(company)) {
    if (lead === me.email.toLowerCase()) continue;
    await notifyUser({
      userEmail: lead,
      companyId: company.id,
      kind: "shift.request",
      title: request.kind === "absage" ? `${me.name} möchte absagen` : `${me.name} möchte verschieben`,
      body: `${place}, ${dayDe(entry.date)}, ${timeRange(entry)}. ${request.kind === "verschieben" ? `Wunsch: ${dayDe(request.date!)}, ${timeRange({ startTime: request.startTime!, endTime: request.endTime })}. ` : ""}${note ? `„${note}"` : ""}`.trim(),
      ref: { type: "shift", id: entry.id, email: me.email.toLowerCase() },
    });
  }
  return NextResponse.json({ ok: true, entry: updated, message: "Angefragt. Deine Leitung entscheidet, bis dahin gilt der Einsatz." }, { status: 201 });
}

/** Leitung entscheidet: { id, email, decision: genehmigt | abgelehnt, answer? } */
export async function PATCH(req: Request) {
  const session = await currentUser();
  if (!session) return fail("Bitte melde dich neu an.", 401);
  const me = await findUser(session.email);
  const company = me ? await adminCompanyOf(me) : null;
  if (!me || !company) return fail("Nur für die Leitung.", 403);
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const decision = body.decision === "genehmigt" || body.decision === "abgelehnt" ? body.decision : null;
  if (!decision) return fail("Entscheidung fehlt.");
  const found = email ? await readEntry(email, String(body.id || "")) : null;
  if (!found || !(await belongsTo(company.id, email, found.entry))) return fail("Einsatz nicht gefunden.", 404);
  const { entry, person } = found;
  // Nur Leute der eigenen Firma.
  if ((await employerOf(person, { companyId: company.id }))?.id !== company.id) return fail("Einsatz nicht gefunden.", 404);
  const r = entry.request;
  if (!r || r.status !== "offen") return fail("Diese Anfrage ist schon erledigt.", 409);
  const answer = text(body.answer, 300) || undefined;
  const place = entry.label || entry.title;
  const done: ShiftRequest = { ...r, status: decision, decidedBy: me.email.toLowerCase(), decidedAt: new Date().toISOString(), answer };
  let next: ScheduleEntry | null = { ...entry, companyId: company.id, request: done };
  if (decision === "genehmigt") {
    if (r.kind === "absage") {
      // Der Einsatz geht aus dem Plan, die Absage bleibt als gelber Beleg stehen (lib/ausfall).
      const kept: AusfallRecord = { id: entry.id, companyId: company.id, email, name: person.name, date: entry.date, startTime: entry.startTime, endTime: entry.endTime, site: siteOf(entry), art: "absage", status: "genehmigt", saidAt: r.createdAt, note: r.note, by: done.decidedBy, byName: me.name, at: done.decidedAt };
      await putJson(ausfallPath(company.id, entry.id), kept);
      await deleteJson(schedulePath(email, entry.id));
      next = null;
    } else {
      next = { ...next, date: r.date || entry.date, startTime: r.startTime || entry.startTime, endTime: r.endTime || entry.endTime };
    }
  }
  if (next) await putJson(schedulePath(email, entry.id), next);
  const what = r.kind === "absage" ? "Absage" : "Verschieben";
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: email, action: "schedule.request.decide", summary: `${what} ${decision}: „${place}" am ${entry.date} von ${person.name}` }).catch(() => undefined);
  await notifyUser({
    userEmail: email,
    companyId: company.id,
    kind: "shift.decision",
    title: decision === "genehmigt" ? (r.kind === "absage" ? "Absage bestätigt" : "Einsatz verschoben") : r.kind === "absage" ? "Absage abgelehnt" : "Verschieben abgelehnt",
    body: `${place}, ${next && decision === "genehmigt" ? `jetzt ${dayDe(next.date)}, ${timeRange(next)}` : `${dayDe(entry.date)}, ${timeRange(entry)}`}.${answer ? ` „${answer}"` : ""}`,
    ...(next ? { ref: { type: "shift" as const, id: entry.id, email } } : {}),
  });
  return NextResponse.json({ ok: true, entry: next, deleted: !next });
}
