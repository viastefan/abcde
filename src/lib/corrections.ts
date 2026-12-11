/**
 * Zeit-Nachträge (Bündel 10): Arbeitskräfte reichen vergessene Zeiten
 * nachträglich ein; der Admin entscheidet in der Freigabe. Erst die
 * Freigabe erzeugt die Schicht (lateEntry) — vorher steht der Antrag
 * nur als „ausstehend" in der Liste, nie im Stundenzettel.
 */
import { listJson } from "./store";
import type { TimeCorrection } from "./types";

export const correctionPath = (companyId: string, id: string) =>
  `tmax/corrections/${companyId}/${id}.json`;
export const correctionPrefix = (companyId: string) => `tmax/corrections/${companyId}/`;

/** Alle Nachträge einer Firma, neueste zuerst. */
export async function listCorrections(companyId: string): Promise<TimeCorrection[]> {
  const all = await listJson<TimeCorrection>(correctionPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** ISO-Zeit aus Datum + lokaler Uhrzeit ("YYYY-MM-DD" + "HH:MM"). */
export function correctionInstant(date: string, time: string): string {
  return new Date(`${date}T${time}:00`).toISOString();
}

/** Brutto-Minuten eines Nachtrags (Ende nach Start, sonst 0). */
export function correctionGrossMinutes(c: { date: string; startTime: string; endTime: string }): number {
  const start = new Date(`${c.date}T${c.startTime}:00`).getTime();
  const end = new Date(`${c.date}T${c.endTime}:00`).getTime();
  return Math.max(0, Math.round((end - start) / 60000));
}
