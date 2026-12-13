/**
 * Zeit-Nachträge (Bündel 10): Arbeitskräfte reichen vergessene Zeiten
 * nachträglich ein; der Admin entscheidet in der Freigabe. Erst die
 * Freigabe erzeugt die Schicht (lateEntry) — vorher steht der Antrag
 * nur als „ausstehend" in der Liste, nie im Stundenzettel.
 */
import { berlinWallMs } from "./planist";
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

/**
 * Zeitzone und Nachtarbeit (Sicherheits-Prüfung, 13.12.2026): Datum und
 * Uhrzeit sind Berliner Wandzeit — früher in Server-Zeit (UTC auf Vercel)
 * gelesen, wodurch eine freigegebene 09:00-Schicht als 10:00/11:00 Uhr
 * gespeichert wurde. Liegt das Ende vor oder auf dem Start (Nachtreinigung
 * 22:00–06:00), endet die Zeit am Folgetag.
 */
function nextDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

function bounds(c: { date: string; startTime: string; endTime: string }): { start: number; end: number } {
  const start = berlinWallMs(c.date, c.startTime);
  const endDate = c.endTime <= c.startTime ? nextDay(c.date) : c.date;
  return { start, end: berlinWallMs(endDate, c.endTime) };
}

/** ISO-Zeit aus Datum + Berliner Uhrzeit ("YYYY-MM-DD" + "HH:MM"). */
export function correctionInstant(date: string, time: string): string {
  return new Date(berlinWallMs(date, time)).toISOString();
}

/** Start und Ende eines Nachtrags als ISO-Zeiten (Ende ggf. am Folgetag). */
export function correctionRange(c: { date: string; startTime: string; endTime: string }): { startAt: string; endAt: string } {
  const b = bounds(c);
  return { startAt: new Date(b.start).toISOString(), endAt: new Date(b.end).toISOString() };
}

/** Brutto-Minuten eines Nachtrags (über Mitternacht wird mitgezählt). */
export function correctionGrossMinutes(c: { date: string; startTime: string; endTime: string }): number {
  if (c.startTime === c.endTime) return 0;
  const b = bounds(c);
  return Math.max(0, Math.round((b.end - b.start) / 60000));
}
