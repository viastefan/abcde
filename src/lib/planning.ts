/**
 * Planungs-Schicht (PlanD-Lücken): Abwesenheiten, Verfügbarkeiten,
 * Schicht-Vorlagen und die Tausch-Börse. Alle Datensätze laufen über
 * denselben Store-Adapter wie der Rest der App (memory | blob).
 */
import { deleteJson, getJson, listJson, putJson } from "./store";
import {
  weekdayOf,
  type Absence,
  type Availability,
  type ScheduleEntry,
  type ShiftTemplate,
  type SwapRequest,
} from "./types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

export const absencePath = (companyId: string, id: string) => `tmax/absences/${companyId}/${id}.json`;
export const absencePrefix = (companyId: string) => `tmax/absences/${companyId}/`;
export const availabilityPath = (email: string) => `tmax/availability/${enc(email)}.json`;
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

export async function getAvailability(email: string): Promise<Availability | null> {
  return getJson<Availability>(availabilityPath(email));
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
 * Konflikt-Warnungen für eine geplante Schicht (PlanD prüft das auch —
 * wir zeigen es ehrlich als Warnung statt still zu blockieren):
 * genehmigte Abwesenheit + hinterlegte Nicht-Verfügbarkeit / Zeitfenster.
 */
export function conflictWarnings(opts: {
  absences: Absence[];
  availability: Availability | null;
  email: string;
  name: string;
  date: string;
  startTime: string;
  endTime?: string;
}): string[] {
  const warnings: string[] = [];
  const absence = approvedAbsenceOn(opts.absences, opts.email, opts.date);
  if (absence) {
    warnings.push(
      `${opts.name} ist am ${opts.date} genehmigt abwesend (${absence.kind === "urlaub" ? "Urlaub" : absence.kind === "krank" ? "Krank" : "Sonstiges"}).`,
    );
  }
  const slot = opts.availability?.weekly[weekdayOf(opts.date)];
  if (slot === "off") {
    warnings.push(`${opts.name} ist an diesem Wochentag als nicht verfügbar eingetragen.`);
  } else if (slot) {
    if (opts.startTime < slot.from || (opts.endTime && opts.endTime > slot.to)) {
      warnings.push(
        `${opts.name} ist an diesem Wochentag nur ${slot.from}–${slot.to} Uhr verfügbar.`,
      );
    }
  }
  return warnings;
}

/** Einsatz auf einen anderen Mitarbeiter übertragen (Datei wandert mit). */
export async function moveEntry(entry: ScheduleEntry, toEmail: string, coverFrom?: string): Promise<ScheduleEntry> {
  // coverFrom: Name der Person, für die eingesprungen wird (Belohnung beim Schichtende).
  const moved: ScheduleEntry = { ...entry, userEmail: toEmail.toLowerCase(), swapOffer: undefined, ...(coverFrom ? { coverFrom } : {}) };
  await deleteJson(schedulePath(entry.userEmail, entry.id));
  await putJson(schedulePath(toEmail, moved.id), moved);
  return moved;
}
