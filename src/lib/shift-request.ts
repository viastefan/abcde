/**
 * Einsatz im Detail und was die Person damit tun kann (Stefan, 15.12.2026):
 * krank melden, absagen, verschieben, nachfragen — im Kalender und auf der
 * Heute-Karte, in App, Web und am Desktop über dieselben zwei Wege:
 *   GET  /api/schedule/detail   alles zu einem Einsatz
 *   POST /api/schedule/request  Anfrage stellen, PATCH: Leitung entscheidet
 *
 * Selbst angelegte Einsätze ändert die Person direkt. Was die Leitung geplant
 * hat, bleibt stehen, bis sie zustimmt; krank melden wirkt als Antrag sofort
 * bei der Leitung (samt Ersatz-Suche nach der Freigabe).
 */
import { randomUUID } from "crypto";
import { recordAudit } from "./audit";
import { findUser } from "./auth";
import { chatPath, convoKey } from "./chat";
import { companyById, companyMembers, companyOfUser } from "./company";
import { homeOf } from "./employers";
import { notifyUser } from "./notify";
import { absencePath, listAbsences, schedulePath } from "./planning";
import { getJson, putJson } from "./store";
import { ABSENCE_LABELS, type Absence, type AbsenceKind, type ChatMessage, type Company, type ScheduleEntry, type StoredUser } from "./types";

export const dayDe = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
/** Zeitraum in einem Satz: ein Tag steht nur einmal da. */
export const spanDe = (from: string, to: string) => (from === to || !to ? dayDe(from) : `${dayDe(from)} bis ${dayDe(to)}`);
export const timeRange = (e: { startTime: string; endTime?: string }) => `${e.startTime}${e.endTime ? `–${e.endTime}` : ""} Uhr`;

/** Vom Arbeitgeber geplant? Dann ändert ihn nur die Leitung. */
export function plannedByLead(e: ScheduleEntry): boolean {
  return Boolean((e.assignedBy && e.assignedBy.toLowerCase() !== e.userEmail.toLowerCase()) || e.planId || e.demandId || e.importBatchId);
}

/** Arbeitgeber eines Einsatzes oder einer Schicht. */
export async function employerOf(me: StoredUser, item: { companyId?: string }): Promise<Company | null> {
  const id = item.companyId || me.homeCompanyId || homeOf(me.email) || null;
  const active = await companyOfUser(me);
  if (!id || active?.id === id) return active;
  // Nur Arbeitgeber, bei denen die Person auch wirklich ist.
  if (!(me.memberships || []).some((m) => m.companyId === id)) return null;
  return companyById(id);
}

/** Alle, die in der Firma entscheiden: Inhaber und Admins. */
export async function leadsOf(company: Company): Promise<string[]> {
  const admins = (await companyMembers(company.id)).filter((m) => m.memberRole === "admin").map((m) => m.email.toLowerCase());
  return [...new Set([company.ownerEmail.toLowerCase(), ...admins])];
}

export async function createAbsence(opts: { me: StoredUser; company: Company; kind: AbsenceKind; from: string; to: string; note?: string }): Promise<Absence> {
  const { me, company, kind, from, to } = opts;
  const absence: Absence = {
    id: randomUUID(),
    companyId: company.id,
    userEmail: me.email.toLowerCase(),
    userName: me.name,
    kind,
    from,
    to,
    note: opts.note?.trim().slice(0, 300) || undefined,
    status: "beantragt",
    createdAt: new Date().toISOString(),
  };
  await putJson(absencePath(company.id, absence.id), absence);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "absence.create",
    summary: `Abwesenheit beantragt: ${ABSENCE_LABELS[kind]} · ${from} bis ${to}`,
  });
  // Autopilot: je nach Einstellung Ersatz suchen oder gleich umplanen. Er sagt der
  // Leitung dann selbst Bescheid, sonst käme dieselbe Nachricht zweimal.
  if (kind === "krank") {
    const { handleSick } = await import("./autopilot");
    if (await handleSick(company, absence).catch((e) => (console.error("[autopilot]", e), null))) return absence;
  }
  if (company.ownerEmail !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "absence.request",
      title: kind === "krank" ? `${me.name} ist krank` : `Abwesenheits-Antrag von ${me.name}`,
      // Eine Mitteilung liegt auf dem Sperrbildschirm: was jemand zur Krankheit schreibt, steht nur in der App.
      body: `${ABSENCE_LABELS[kind]} · ${spanDe(from, to)}${absence.note && kind !== "krank" ? ` · „${absence.note}"` : ""} — wartet auf deine Entscheidung.`,
      ref: { type: "absence", id: absence.id, email: me.email.toLowerCase() },
    });
  }
  return absence;
}

/** Krank für diesen Einsatz: ein offener oder genehmigter Antrag deckt den Tag schon ab? */
export async function absenceOn(companyId: string, email: string, date: string): Promise<Absence | null> {
  const mine = (await listAbsences(companyId)).filter((a) => a.userEmail.toLowerCase() === email.toLowerCase() && a.status !== "abgelehnt" && a.from <= date && a.to >= date);
  return mine[0] || null;
}

/** Rückfrage zum Einsatz: landet als echte Nachricht im Team-Chat bei der Leitung. */
export async function askLead(opts: { me: StoredUser; company: Company; entry: ScheduleEntry; text: string }): Promise<void> {
  const { me, company, entry } = opts;
  const from = me.email.toLowerCase();
  const planner = entry.assignedBy?.toLowerCase();
  const leads = await leadsOf(company);
  const to = planner && planner !== from && leads.includes(planner) ? planner : company.ownerEmail.toLowerCase();
  if (to === from) return;
  const body = `${entry.label || entry.title}, ${dayDe(entry.date)}, ${timeRange(entry)}:\n${opts.text}`.slice(0, 2000);
  const key = convoKey(from, to);
  const message: ChatMessage = { id: randomUUID(), companyId: company.id, convoKey: key, fromEmail: from, fromName: me.name, toEmail: to, body, createdAt: new Date().toISOString() };
  await putJson(chatPath(company.id, key, message.id), message);
  await notifyUser({ userEmail: to, companyId: company.id, kind: "chat.message", title: `Frage zur Schicht von ${me.name}`, body: body.slice(0, 200), ref: { type: "chat", id: message.id, email: from } });
}

/** Einsatz lesen, samt Besitzer; null, wenn es ihn nicht gibt. */
export async function readEntry(email: string, id: string): Promise<{ entry: ScheduleEntry; person: StoredUser } | null> {
  if (!/^[\w-]{1,80}$/.test(id)) return null;
  const [entry, person] = await Promise.all([getJson<ScheduleEntry>(schedulePath(email, id)), findUser(email)]);
  return entry && person ? { entry, person } : null;
}
