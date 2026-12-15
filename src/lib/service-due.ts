/**
 * Wiederkehrende Reinigungen je Objekt (Stefan, 15.12.2026): Wann war die letzte
 * Fenster- oder Grundreinigung, wann ist die nächste dran? Der Rhythmus ist der
 * Abstand. Tägliches und Wöchentliches steht im Plan und braucht keine Erinnerung.
 */
import { SERVICES, type Service, type ServiceId } from "./onsite-data";

export const EVERY: Record<string, number> = { monatlich: 30, "jedes Quartal": 91, halbjährlich: 182, jährlich: 365 };
/** Was üblich ist, als Vorschlag. Entscheiden tut die Leitung. */
const USUAL: Partial<Record<ServiceId, [RegExp | null, string][]>> = {
  fenster: [[/praxis|klinik|arzt|laden|shop|restaurant|caf|hotel|studio/i, "monatlich"], [null, "jedes Quartal"]],
  grund: [[/praxis|klinik|arzt|kita|schule|fitness|studio/i, "halbjährlich"], [null, "jährlich"]],
  teppich: [[null, "jährlich"]],
  fassade: [[null, "jährlich"]],
};
export const usualRhythm = (id: ServiceId, site: string) => USUAL[id]?.find(([re]) => !re || re.test(site))?.[1];

const WORDS: Partial<Record<ServiceId, RegExp>> = { fenster: /fenster|glasreinig|scheiben/i, grund: /grundreinig/i, teppich: /teppich|polster/i, fassade: /fassade|photovoltaik|solar/i, bau: /bau(end|schluss)?reinig/i };
/** Gehört ein Aufgaben- oder Einsatz-Titel zu dieser Reinigung? */
export const isService = (id: ServiceId, text: string) => Boolean(WORDS[id]?.test(text));

const plus = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export type Due = { service: ServiceId; name: string; rhythm: string; last?: string; next?: string; days?: number; state: "ueberfaellig" | "bald" | "ok" | "unbekannt"; snoozed?: boolean };

export function dueOf(s: Service, today: string, seen?: string): Due | null {
  const every = EVERY[s.rhythm || ""];
  if (!every) return null;
  const last = [s.lastDone, seen].filter(Boolean).sort().pop();
  const base: Due = { service: s.id, name: SERVICES.find((x) => x.id === s.id)!.name, rhythm: s.rhythm!, state: "unbekannt", snoozed: Boolean(s.snooze && s.snooze > today) };
  if (!last) return base;
  const next = plus(last, every);
  const days = daysBetween(today, next);
  return { ...base, last, next, days, state: days < 0 ? "ueberfaellig" : days <= Math.min(14, Math.round(every / 4)) ? "bald" : "ok" };
}
