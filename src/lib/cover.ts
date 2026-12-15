/**
 * Vertretung bei Abwesenheit (Bündel 8): Für die betroffenen Einsätze
 * einer (beantragten oder genehmigten) Abwesenheit schlägt das System
 * Vertretungen vor — gleiche Firma, an dem Tag nicht selbst abwesend,
 * kein kollidierender Einsatz. Die Reihenfolge entsteht aus der
 * hinterlegten Qualifikation: Objekt-Name und Bereichs-Schlagworte
 * des Putzplans gegen die Qualifikationen der Person.
 *
 * Wichtig: Vorschläge werden gerechnet, solange die Vorkommen noch
 * existieren (Antrag „beantragt") ODER nachdem der Admin eine
 * Vertretung schon bestätigt hat — bestätigte Übergaben überleben
 * die Genehmigung, weil removeAbsenceOccurrences umgehängte
 * Aufgaben/Einträge nicht mehr der abwesenden Person zurechnet.
 */
import { companyMembers } from "./company";
import { entriesAt } from "./workdata";
import { listAbsences, listEntries, moveEntry } from "./planning";
import { companyTasks, listPlans, planTaskPath, todayStr } from "./plans";
import { getJson, putJson } from "./store";
import type {
  Absence,
  Company,
  ScheduleEntry,
  StoredUser,
  Task,
} from "./types";

export type CoverSuggestion = {
  email: string;
  name: string;
  score: number;
  /** Kurze, ehrliche Gründe: „Objekt passt", „Bereich: Fenster", „Frei". */
  reasons: string[];
};

export type CoverOccurrence = {
  entry: ScheduleEntry;
  /** Zugehörige Putzplan-Aufgabe (wird bei der Übergabe mit umgehängt). */
  taskId?: string;
  planTitle?: string;
  siteName?: string;
  suggestions: CoverSuggestion[];
};

function norm(s: string): string {
  return s.trim().toLowerCase();
}

function overlaps(a: ScheduleEntry, b: ScheduleEntry): boolean {
  if (a.date !== b.date) return false;
  if (!a.endTime || !b.endTime) return a.startTime === b.startTime;
  return a.startTime < b.endTime && b.startTime < a.endTime;
}

/**
 * Betroffene Einsätze + gerankte Vertretungen zu einer Abwesenheit.
 * Zeitraum: ab heute (Vergangenheit wird nicht mehr vertreten) bis
 * zum Abwesenheits-Ende.
 */
export async function coverSuggestions(
  company: Company,
  owner: StoredUser,
  absence: Absence,
): Promise<CoverOccurrence[]> {
  const absentEmail = absence.userEmail.toLowerCase();
  const from = absence.from < todayStr() ? todayStr() : absence.from;
  const to = absence.to;
  if (to < from) return [];

  const members = await companyMembers(company.id);
  const people = [owner, ...members.filter((m) => m.email.toLowerCase() !== owner.email.toLowerCase())];
  const absent = people.find((p) => p.email.toLowerCase() === absentEmail);
  if (!absent) return [];

  const [absences, plans, tasks] = await Promise.all([
    listAbsences(company.id),
    listPlans(company.id),
    companyTasks(company.id),
  ]);
  const planById = new Map(plans.map((p) => [p.id, p]));

  const entries = (await entriesAt(company.id, absent.email)).filter(
    (e) => e.date >= from && e.date <= to,
  );

  // Kandidaten einmalig laden: eigene Einsätze (Kollision) je Person.
  const candidates = people.filter(
    (p) => p.email.toLowerCase() !== absentEmail && (p.memberRole || "worker") !== "client",
  );
  const candidateEntries = new Map<string, ScheduleEntry[]>();
  for (const c of candidates) {
    candidateEntries.set(c.email.toLowerCase(), await listEntries(c.email));
  }

  const occurrences: CoverOccurrence[] = [];
  for (const entry of entries.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))) {
    const plan = entry.planId ? planById.get(entry.planId) : undefined;
    const task = entry.planId
      ? tasks.find(
          (t: Task) =>
            t.planId === entry.planId &&
            t.date === entry.date &&
            t.forEmail.toLowerCase() === absentEmail,
        )
      : undefined;

    const suggestions: CoverSuggestion[] = [];
    for (const c of candidates) {
      const cEmail = c.email.toLowerCase();
      // Selbst abwesend (genehmigt oder beantragt) an dem Tag?
      const away = absences.some(
        (a) =>
          a.userEmail.toLowerCase() === cEmail &&
          a.id !== absence.id &&
          a.status !== "abgelehnt" &&
          a.from <= entry.date &&
          entry.date <= a.to,
      );
      if (away) continue;
      const own = candidateEntries.get(cEmail) || [];
      if (own.some((e) => overlaps(e, entry))) continue;

      const quals = (c.qualifications || []).map(norm).filter(Boolean);
      let score = 0;
      const reasons: string[] = [];
      if (plan) {
        if (quals.some((q) => q === norm(plan.siteName) || norm(plan.siteName).includes(q) || q.includes(norm(plan.siteName)))) {
          score += 3;
          reasons.push("Objekt passt");
        }
        for (const area of plan.areas || []) {
          if (quals.includes(norm(area.label))) {
            score += 2;
            reasons.push(`Bereich: ${area.label}`);
          }
        }
      } else {
        // Ohne Plan ist der Einsatz selbst der Kontext: Ort/Kunde (label)
        // und Titel gegen die Qualifikationen der Person halten.
        const label = norm(entry.label || "");
        const title = norm(entry.title || "");
        if (label && quals.some((q) => q === label || label.includes(q) || q.includes(label))) {
          score += 3;
          reasons.push("Objekt passt");
        } else if (title && quals.some((q) => q === title || title.includes(q) || q.includes(title))) {
          score += 2;
          reasons.push("Bereich passt");
        }
      }
      if (reasons.length === 0) reasons.push("Frei am Tag");
      suggestions.push({ email: c.email, name: c.name, score, reasons });
    }
    suggestions.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    occurrences.push({
      entry,
      taskId: task?.id,
      planTitle: plan?.title,
      siteName: plan?.siteName,
      suggestions: suggestions.slice(0, 3),
    });
  }
  return occurrences;
}

/**
 * Übergabe ausführen: Einsatz wandert zur Vertretung, die zugehörige
 * Putzplan-Aufgabe (falls benannt) gleich mit. Gibt beides zurück.
 */
export async function confirmCover(opts: {
  entry: ScheduleEntry;
  taskId?: string;
  toEmail: string;
  coverFrom?: string;
}): Promise<{ entry: ScheduleEntry; taskMoved: boolean }> {
  const moved = await moveEntry(opts.entry, opts.toEmail, opts.coverFrom);
  let taskMoved = false;
  if (opts.taskId) {
    const task = await getJson<Task>(planTaskPath(opts.taskId));
    if (task && task.forEmail.toLowerCase() !== opts.toEmail.toLowerCase()) {
      await putJson(planTaskPath(task.id), { ...task, forEmail: opts.toEmail.toLowerCase() });
      taskMoved = true;
    }
  }
  return { entry: moved, taskMoved };
}
