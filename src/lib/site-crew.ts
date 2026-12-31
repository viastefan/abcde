/**
 * Wer gehört gerade zu einem Objekt? (31.12.2026)
 * Früher zählten nur Putzpläne und Aufgaben. Wer mit einem einzelnen Einsatz eingeteilt war (der übliche Weg am iPhone),
 * sah dort weder Zugang noch Übergabe und stand auf der Objekt-Seite nicht dabei. Jetzt zählt auch jeder Einsatz
 * von gestern bis in zwei Wochen und eine laufende Schicht.
 */
import { companyTasks, listPlans, todayStr } from "./plans";
import type { CleaningPlan, Company, JobSite, ScheduleEntry, StoredUser, Task } from "./types";
import { entriesAt, shiftsAt } from "./workdata";

const norm = (s: string | undefined) => (s || "").trim().toLowerCase();

export function shiftDay(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Steht dieser Einsatz an diesem Objekt? */
export const entryAt = (e: Pick<ScheduleEntry, "label" | "title">, site: Pick<JobSite, "name">) => norm(e.label || e.title) === norm(site.name);

/** Fest eingeteilt oder mit einer Aufgabe am Objekt. */
export function planCrew(site: JobSite, plans: CleaningPlan[], tasks: Task[]): Set<string> {
  const crew = new Set<string>();
  for (const p of plans) if (p.siteId === site.id || norm(p.siteName) === norm(site.name)) crew.add(norm(p.assigneeEmail));
  for (const t of tasks) if (norm(t.siteName) === norm(site.name) && t.forEmail) crew.add(norm(t.forEmail));
  return crew;
}

/** Einsatz von gestern bis in zwei Wochen oder eine Schicht, die gerade läuft. */
export async function bookedAt(companyId: string, email: string, site: JobSite): Promise<boolean> {
  const from = shiftDay(todayStr(), -1), to = shiftDay(todayStr(), 14);
  if ((await entriesAt(companyId, email)).some((e) => e.date >= from && e.date <= to && entryAt(e, site))) return true;
  return (await shiftsAt(companyId, email)).some((s) => !s.endAt && norm(s.label) === norm(site.name));
}

/** Darf diese Kraft die Hinweise und die Übergabe dieses Objekts sehen? Die Leitung immer. */
export async function worksAt(me: StoredUser, company: Company, site: JobSite): Promise<boolean> {
  if (me.role === "lead") return true;
  const [plans, tasks] = await Promise.all([listPlans(company.id), companyTasks(company.id)]);
  return planCrew(site, plans, tasks).has(norm(me.email)) || bookedAt(company.id, me.email, site);
}
