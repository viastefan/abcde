/**
 * Putzpläne (Betreiber-Modus): Ein Plan beschreibt eine wiederkehrende
 * Reinigung je Objekt. Diese Schicht macht daraus echte Termine —
 * sie „materialisiert" je Vorkommen einen Einsatz (ScheduleEntry) und
 * eine Aufgabe (Task mit frischer Bereichs-Checkliste), damit beides
 * ohne weiteres Zutun in der Heute-Ansicht der Arbeitskraft erscheint.
 *
 * Regeln:
 *  - Rollierender Horizont: Es werden immer die nächsten
 *    HORIZON_DAYS Tage ab heute vorgehalten. Aufgefüllt wird beim
 *    Anlegen/Ändern eines Plans und bei jedem Admin-Aufruf der
 *    Übersicht (Heute-Dashboard) — idempotent über planId + Datum,
 *    es entsteht nie ein Duplikat.
 *  - Entfernen (Plan pausiert/geändert/gelöscht): Zukünftige, noch
 *    unangetastete Vorkommen werden wieder entfernt. Sobald eine
 *    Aufgabe begonnen wurde (Bereich abgehakt) oder abgeschlossen
 *    ist, bleibt sie als ehrlicher Verlauf stehen.
 *  - Zeiten/Daten laufen über denselben Store-Adapter wie alles
 *    andere (memory | blob).
 */
import { randomUUID } from "crypto";
import { deleteJson, listJson, putJson } from "./store";
import { normalizeTask } from "./normalize";
import { approvedAbsenceOn, listAbsences, schedulePath, schedulePrefix } from "./planning";
import {
  eachDate,
  weekdayOf,
  type CleaningPlan,
  type ScheduleEntry,
  type Task,
} from "./types";

export const planPath = (companyId: string, id: string) => `tmax/plans/${companyId}/${id}.json`;
export const planPrefix = (companyId: string) => `tmax/plans/${companyId}/`;

const taskPrefix = "tmax/tasks/";
const taskPath = (id: string) => `${taskPrefix}${id}.json`;

/** So viele Tage im Voraus werden Vorkommen erzeugt. */
export const HORIZON_DAYS = 28;

function dateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function todayStr(): string {
  return dateStr(new Date());
}

/** Alle Pläne einer Firma (aktive zuerst, dann nach Objekt/Titel). */
export async function listPlans(companyId: string): Promise<CleaningPlan[]> {
  const all = await listJson<CleaningPlan>(planPrefix(companyId));
  return all.sort(
    (a, b) =>
      Number(b.active) - Number(a.active) ||
      a.siteName.localeCompare(b.siteName) ||
      a.title.localeCompare(b.title),
  );
}

/** Die Tage, an denen ein Plan in einem Zeitraum läuft (aufsteigend). */
export function planDates(plan: CleaningPlan, from: string, to: string): string[] {
  const start = plan.startsOn > from ? plan.startsOn : from;
  const end = plan.endsOn && plan.endsOn < to ? plan.endsOn : to;
  if (end < start) return [];
  return eachDate(start, end).filter((d) => plan.weekdays.includes(weekdayOf(d)));
}

export async function companyTasks(companyId: string): Promise<Task[]> {
  const all = (await listJson<Task>(taskPrefix)).map(normalizeTask);
  return all.filter((t) => t.companyId === companyId);
}

/** Speicherpfad einer Aufgabe (für die Vertretungs-Übergabe, Bündel 8). */
export const planTaskPath = taskPath;

/**
 * Vorkommen eines Plans bis zum Horizont erzeugen (fehlende ergänzen).
 * Gibt zurück, wie viele Aufgaben neu entstanden sind.
 */
export async function materializePlan(
  plan: CleaningPlan,
  existing?: { tasks: Task[]; entries: ScheduleEntry[] },
): Promise<{ created: number }> {
  if (!plan.active) return { created: 0 };
  const today = todayStr();
  const horizon = dateStr(new Date(Date.now() + HORIZON_DAYS * 86_400_000));
  // Genehmigte Abwesenheit blockt die Materialisierung: An Tagen, an
  // denen die Person genehmigt abwesend ist, entsteht kein Vorkommen.
  const absences = await listAbsences(plan.companyId);
  const dates = planDates(plan, today, horizon).filter(
    (d) => !approvedAbsenceOn(absences, plan.assigneeEmail, d),
  );
  if (dates.length === 0) return { created: 0 };

  const tasks = existing?.tasks ?? (await companyTasks(plan.companyId));
  const entries = existing?.entries ?? (await listJson<ScheduleEntry>(schedulePrefix(plan.assigneeEmail)));
  const haveTask = new Set(
    tasks.filter((t) => t.planId === plan.id).map((t) => t.date),
  );
  const haveEntry = new Set(
    entries.filter((e) => e.planId === plan.id).map((e) => e.date),
  );

  let created = 0;
  for (const date of dates) {
    if (!haveEntry.has(date)) {
      const entry: ScheduleEntry = {
        id: randomUUID(),
        userEmail: plan.assigneeEmail,
        companyId: plan.companyId,
        date,
        startTime: plan.startTime,
        endTime: plan.endTime,
        title: plan.title,
        label: plan.siteName,
        assignedBy: plan.createdBy,
        planId: plan.id,
        createdAt: new Date().toISOString(),
      };
      await putJson(schedulePath(plan.assigneeEmail, entry.id), entry);
    }
    if (!haveTask.has(date)) {
      const task: Task = {
        id: randomUUID(),
        companyId: plan.companyId,
        title: plan.title,
        forEmail: plan.assigneeEmail,
        createdBy: plan.createdBy,
        planId: plan.id,
        siteName: plan.siteName,
        date,
        dueTime: plan.startTime,
        note: plan.note,
        areas: plan.areas.map((a) => ({
          id: randomUUID(),
          label: a.label,
          icon: a.icon,
          done: false,
        })),
        createdAt: new Date().toISOString(),
      };
      await putJson(taskPath(task.id), task);
      created += 1;
    }
  }
  return { created };
}

/** Alle aktiven Pläne einer Firma auffüllen (Heute-Herzschlag des Admins). */
export async function materializeCompanyPlans(companyId: string): Promise<void> {
  const plans = await listPlans(companyId);
  const active = plans.filter((p) => p.active);
  if (active.length === 0) return;
  const tasks = await companyTasks(companyId);
  // Einsätze je betroffener Person einmal laden statt je Plan.
  const byAssignee = new Map<string, ScheduleEntry[]>();
  for (const email of new Set(active.map((p) => p.assigneeEmail))) {
    byAssignee.set(email, await listJson<ScheduleEntry>(schedulePrefix(email)));
  }
  for (const plan of active) {
    await materializePlan(plan, { tasks, entries: byAssignee.get(plan.assigneeEmail) || [] });
  }
}

/**
 * Zukünftige, unangetastete Vorkommen eines Plans entfernen (ab `from`,
 * Standard: heute). Begonnene/abgeschlossene Aufgaben bleiben stehen.
 * Gibt die Zahl entfernter Aufgaben zurück.
 */
export async function removeFutureOccurrences(
  plan: CleaningPlan,
  from = todayStr(),
): Promise<{ removed: number }> {
  const tasks = await companyTasks(plan.companyId);
  let removed = 0;
  for (const task of tasks) {
    if (task.planId !== plan.id || task.date < from) continue;
    const touched = Boolean(task.completedAt) || task.areas.some((a) => a.done);
    if (touched) continue;
    await deleteJson(taskPath(task.id));
    removed += 1;
  }
  const entries = await listJson<ScheduleEntry>(schedulePrefix(plan.assigneeEmail));
  for (const entry of entries) {
    if (entry.planId !== plan.id || entry.date < from) continue;
    await deleteJson(schedulePath(plan.assigneeEmail, entry.id));
  }
  return { removed };
}

/**
 * Plan-Vorkommen einer Person in einem Zeitraum entfernen — wird beim
 * Genehmigen einer Abwesenheit gerufen: Was an den Abwesenheits-Tagen
 * (ab heute) noch unangetastet aus Putzplänen ansteht, fällt weg;
 * begonnene Arbeit bleibt als Verlauf stehen. Zusammen mit der
 * Blockade in materializePlan entsteht dort auch nichts Neues.
 */
export async function removeAbsenceOccurrences(
  companyId: string,
  email: string,
  from: string,
  to: string,
): Promise<{ removed: number }> {
  const lower = email.toLowerCase();
  const plans = (await listPlans(companyId)).filter((p) => p.assigneeEmail.toLowerCase() === lower);
  if (plans.length === 0) return { removed: 0 };
  const planIds = new Set(plans.map((p) => p.id));
  const start = from < todayStr() ? todayStr() : from;
  if (to < start) return { removed: 0 };
  let removed = 0;
  const tasks = await companyTasks(companyId);
  for (const task of tasks) {
    if (!task.planId || !planIds.has(task.planId)) continue;
    // Bündel 8: Eine Aufgabe, die schon als Vertretung an eine andere
    // Person umgehängt wurde, gehört nicht mehr der abwesenden Person —
    // sie bleibt stehen (der Einsatz findet ja statt, nur vertreten).
    if (task.forEmail.toLowerCase() !== lower) continue;
    if (task.date < start || task.date > to) continue;
    const touched = Boolean(task.completedAt) || task.areas.some((a) => a.done);
    if (touched) continue;
    await deleteJson(taskPath(task.id));
    removed += 1;
  }
  const entries = await listJson<ScheduleEntry>(schedulePrefix(email));
  for (const entry of entries) {
    if (!entry.planId || !planIds.has(entry.planId)) continue;
    if (entry.date < start || entry.date > to) continue;
    await deleteJson(schedulePath(email, entry.id));
  }
  return { removed };
}
