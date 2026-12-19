/**
 * Welcher Lohn gilt an welchem Tag (16.12.2026). Reine Rechnung ohne
 * Speicher, damit Lohn, Stundenzettel und Objekt-Zahlen dasselbe rechnen.
 *
 * Gesetz: Ein vereinbarter Lohn wird nie überschrieben. Eine Änderung
 * (lib/amendments.ts) hängt einen Schritt an; Arbeit von davor behält ihren Satz.
 */
import type { Company, PayrollProfile } from "./types";

export type RateStep = { from: string; rate: number };
export const SINCE_ALWAYS = "0000-01-01";

export const berlinDay = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(now);

/** Stundenlohn am Tag (YYYY-MM-DD), ohne Tag: heute. */
export function rateOn(p: PayrollProfile | undefined, day = berlinDay()): number | undefined {
  const step = [...(p?.rates || [])].sort((a, b) => a.from.localeCompare(b.from)).filter((s) => s.from <= day).pop();
  const r = step ? step.rate : p?.hourlyRate;
  return typeof r === "number" && Number.isFinite(r) && r > 0 ? r : undefined;
}

/** Neuer Satz ab einem Tag; spätere Schritte ersetzt er, frühere bleiben. */
export function withRate(p: PayrollProfile | undefined, from: string, rate: number): PayrollProfile {
  const old = p?.rates?.length ? p.rates : p?.hourlyRate ? [{ from: SINCE_ALWAYS, rate: p.hourlyRate }] : [];
  if (!old.length) return { ...(p || {}), hourlyRate: rate };
  const rates = [...old.filter((s) => s.from < from), { from, rate }];
  const next = { ...(p || {}), rates };
  return { ...next, hourlyRate: rateOn(next) ?? rate };
}

/**
 * Gesetzlicher Mindestlohn (nur Deutschland, § 1 MiLoG und Anpassungs-
 * verordnung). Nur ein Hinweis: Branchenlöhne und Ausnahmen kennt die App nicht.
 */
export function minimumWage(company: Company, day: string): number | undefined {
  if (company.region && company.region.country !== "DE") return undefined;
  return day >= "2027-01-01" ? 14.6 : day >= "2026-01-01" ? 13.9 : undefined;
}

/** Niemand entscheidet über sich selbst, außer der Inhaberin. */
export const ownCase = (company: Pick<Company, "ownerEmail">, actor: string, target: string) =>
  actor.toLowerCase() === target.toLowerCase() && actor.toLowerCase() !== company.ownerEmail.toLowerCase();
export const OWN_CASE_TEXT = "Über deine eigenen Zeiten und deinen Lohn entscheidet die Inhaberin oder eine andere Leitung.";
