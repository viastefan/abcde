/**
 * Planungs-Schicht (PlanD-Lücken): Abwesenheiten, Verfügbarkeiten,
 * Schicht-Vorlagen und die Tausch-Börse. Alle Datensätze laufen über
 * denselben Store-Adapter wie der Rest der App (memory | blob).
 */
import { getAvailabilityV2, listExceptions, windowsForDate, withinWindows } from "./availability2";
import { deleteJson, listJson, putJson } from "./store";
import {
  type Absence,
  type AvailabilityException,
  type AvailabilityV2,
  type ScheduleEntry,
  type ShiftTemplate,
  type SwapRequest,
} from "./types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

export const absencePath = (companyId: string, id: string) => `tmax/absences/${companyId}/${id}.json`;
export const absencePrefix = (companyId: string) => `tmax/absences/${companyId}/`;
export const templatePath = (companyId: string, id: string) => `tmax/templates/${companyId}/${id}.json`;
export const templatePrefix = (companyId: string) => `tmax/templates/${companyId}/`;
export const swapPath = (companyId: string, id: string) => `tmax/swaps/${companyId}/${id}.json`;
export const swapPrefix = (companyId: string) => `tmax/swaps/${companyId}/`;
export const schedulePath = (email: string, id: string) => `tmax/schedule/${enc(email)}/${id}.json`;
export const schedulePrefix = (email: string) => `tmax/schedule/${enc(email)}/`;

export async function listAbsences(companyId: string): Promise<Absence[]> {
  const all = await listJson<Absence>(absencePrefix(companyId));
  return all.sort((a, b) => a.from.localeCompare(b.from) || a.createdAt.localeCompare(b.createdAt));
}

export async function listTemplates(companyId: string): Promise<ShiftTemplate[]> {
  const all = await listJson<ShiftTemplate>(templatePrefix(companyId));
  return all.sort((a, b) => a.title.localeCompare(b.title));
}

export async function listSwaps(companyId: string): Promise<SwapRequest[]> {
  const all = await listJson<SwapRequest>(swapPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export type StoredAvailability = { week: AvailabilityV2 | null; exceptions: AvailabilityException[] };

/** Verfügbarkeit in dieser Firma: Wochenregel und einzelne Tage (lib/availability2, dieselbe Quelle wie die Auto-Einteilung). */
export async function getAvailability(companyId: string, email: string): Promise<StoredAvailability> {
  const [week, exceptions] = await Promise.all([getAvailabilityV2(companyId, email), listExceptions(companyId, email)]);
  return { week, exceptions };
}

export async function listEntries(email: string): Promise<ScheduleEntry[]> {
  const all = await listJson<ScheduleEntry>(schedulePrefix(email));
  return all.sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`));
}

/** Genehmigte Abwesenheit eines Mitarbeiters an einem Tag (oder null). */
export function approvedAbsenceOn(absences: Absence[], email: string, date: string): Absence | null {
  const lower = email.toLowerCase();
  return (
    absences.find(
      (a) => a.userEmail.toLowerCase() === lower && a.status === "genehmigt" && a.from <= date && date <= a.to,
    ) || null
  );
}

/**
 * Kurze Warnungen für den Konnektor (lib/mcp/tools): genehmigte Abwesenheit und hinterlegte Verfügbarkeit.
 * Beim Planen von Hand gilt die volle Prüfung mit Ruhezeit und Stunden: `planHints` in lib/assignment.
 */
export function conflictWarnings(opts: {
  absences: Absence[];
  availability: StoredAvailability;
  email: string;
  name: string;
  date: string;
  startTime: string;
  endTime?: string;
}): string[] {
  const warnings: string[] = [];
  // „31. Dezember", mittags gerechnet, damit keine Zeitzone den Tag verschiebt.
  const on = new Date(`${opts.date}T12:00:00Z`).toLocaleDateString("de-DE", { day: "numeric", month: "long", timeZone: "UTC" });
  const absence = approvedAbsenceOn(opts.absences, opts.email, opts.date);
  if (absence) {
    warnings.push(
      // Krankheit nennt dieser Satz nie: er geht auch über den Konnektor hinaus.
      `${opts.name} ist am ${on} genehmigt abwesend${absence.kind === "urlaub" ? " (Urlaub)" : ""}.`,
    );
  }
  const windows = windowsForDate(opts.availability.week, opts.availability.exceptions, opts.date);
  if (windows === "off") {
    warnings.push(`${opts.name} ist am ${on} als nicht verfügbar eingetragen.`);
  } else if (windows?.length && !withinWindows(windows, opts.startTime, opts.endTime)) {
    warnings.push(`${opts.name} ist am ${on} nur ${windows.map((w) => `${w.from}–${w.to}`).join(" und ")} Uhr verfügbar.`);
  }
  return warnings;
}

/** Einsatz auf einen anderen Mitarbeiter übertragen (Datei wandert mit). */
export async function moveEntry(entry: ScheduleEntry, toEmail: string, coverFrom?: string): Promise<ScheduleEntry> {
  // coverFrom: Name der Person, für die eingesprungen wird (Belohnung beim Schichtende).
  // Eine Absage oder ein Zeitwunsch gehört der bisherigen Person und geht nicht mit.
  const moved: ScheduleEntry = { ...entry, userEmail: toEmail.toLowerCase(), swapOffer: undefined, request: undefined, ...(coverFrom ? { coverFrom, coverAt: new Date().toISOString() } : {}) };
  await deleteJson(schedulePath(entry.userEmail, entry.id));
  await putJson(schedulePath(toEmail, moved.id), moved);
  return moved;
}
