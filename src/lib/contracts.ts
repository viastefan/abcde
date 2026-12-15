import type { Contract, ContractStatus } from "./types";

/**
 * Verträge rechnen (13.12.2026): reine Logik, ohne Speicher.
 * Status, Monatswert, nächstmögliches Ende und Hinweise werden hier
 * deterministisch berechnet — die Oberfläche zeigt nur das Ergebnis.
 */

const DAY = 86_400_000;

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Wirksamer Status: ein Enddatum in der Vergangenheit beendet den Vertrag. */
export function contractStatus(c: Contract, today = ymd(new Date())): ContractStatus {
  if (c.endDate && c.endDate < today) return "beendet";
  if (c.status) return c.status;
  return "aktiv";
}

/** Monatswert in Euro: Pauschale oder Stunden × Satz (ohne Plan-Stunden 0). */
export function monthlyValue(c: Contract): number {
  if (c.billing === "pauschal") return c.monthlyFee || 0;
  return Math.round((c.hoursPerMonth || 0) * (c.hourlyRate || 0) * 100) / 100;
}

/**
 * Nächstmögliches Vertragsende bei Kündigung heute: Frist in Monaten
 * zum Monatsende. Steht ein festes Ende früher, gilt das.
 */
export function earliestEnd(c: Contract, now = new Date()): string {
  const months = Math.max(0, c.noticeMonths ?? 1);
  const end = new Date(now.getFullYear(), now.getMonth() + months + 1, 0);
  const s = ymd(end);
  return c.endDate && c.endDate < s ? c.endDate : s;
}

/** Tage bis zum Enddatum (negativ = vorbei), ohne Enddatum null. */
export function daysLeft(c: Contract, now = new Date()): number | null {
  if (!c.endDate) return null;
  const end = new Date(`${c.endDate}T23:59:59`).getTime();
  return Math.ceil((end - now.getTime()) / DAY);
}

/** Der eine Hinweis je Vertrag. Der Text dazu steht in der Oberfläche (`ctr.h.*`). */
export type ContractHint = { key: "beendet" | "entwurf" | "gekuendigt" | "gekuendigtOffen" | "startet" | "endet" | "aktiv"; tone: "red" | "blue" | "grey" | "green"; days?: number; date?: string };
export function contractHint(c: Contract, now = new Date()): ContractHint {
  const st = contractStatus(c, ymd(now));
  const left = daysLeft(c, now);
  if (st === "beendet") return { key: "beendet", tone: "grey" };
  if (st === "entwurf") return { key: "entwurf", tone: "blue" };
  if (st === "gekuendigt") return left === null ? { key: "gekuendigtOffen", tone: "red" } : { key: "gekuendigt", tone: "red", days: Math.max(0, left) };
  if (c.startDate && c.startDate > ymd(now)) return { key: "startet", tone: "blue", date: c.startDate };
  if (left !== null && left <= 60) return { key: "endet", tone: "red", days: Math.max(0, left) };
  return { key: "aktiv", tone: "green" };
}

export function dateDe(iso?: string): string {
  if (!iso) return "";
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" });
}

/** Summe der aktiven Monatswerte. */
export function portfolio(list: Contract[], now = new Date()) {
  const today = ymd(now);
  const active = list.filter((c) => contractStatus(c, today) === "aktiv");
  const value = active.reduce((sum, c) => sum + monthlyValue(c), 0);
  const ending = list.filter((c) => {
    const st = contractStatus(c, today);
    const left = daysLeft(c, now);
    return (st === "aktiv" || st === "gekuendigt") && left !== null && left >= 0 && left <= 60;
  }).length;
  return { active: active.length, value: Math.round(value * 100) / 100, ending };
}
