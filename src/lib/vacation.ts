/**
 * Urlaubskonto (Stefan, 15.12.2026: „Wie macht man das im Urlaub so?"). Gerechnet
 * wird je Kalenderjahr, wie es in DACH üblich ist:
 *  - Anspruch, den die Leitung für die Person festlegt, sonst der gesetzliche Mindesturlaub des Landes (Stefan, 26.12.2026, 11:55:
 *    „wie kommt er auf 30, das weiß er ja gar nicht"): volle Wochen mal eigene Arbeitstage, in Deutschland also 20 bei fünf Tagen
 *  - Teilzeit: nur die eigenen Arbeitstage zählen, der Standard schrumpft mit
 *  - Eintritt im Jahr: ein Zwölftel je vollem Monat. Wer in der ersten Hälfte
 *    anfängt, hat mindestens die vollen gesetzlichen Wochen (§§ 4, 5 BUrlG)
 *  - Rest aus dem Vorjahr erst, wenn die Leitung ihn übernimmt
 *  - Feiertage und kranke Tage kosten keinen Urlaubstag (§ 9 BUrlG)
 */
import { holidaysOf } from "./holidays";
import type { Country, Region } from "./region";
import { eachDate, weekdayOf, type Absence, type EmployeeTerms, type StoredUser } from "./types";

export const VACATION: Record<Country, { weeks: number; carryUntil: (year: number) => string; law: string; carryText: string }> = {
  DE: { weeks: 4, carryUntil: (y) => `${y}-03-31`, law: "Bundesurlaubsgesetz", carryText: "Was vom Vorjahr übrig ist, gilt bis 31. März, wenn die Leitung rechtzeitig daran erinnert hat." },
  AT: { weeks: 5, carryUntil: (y) => `${y + 1}-12-31`, law: "Urlaubsgesetz", carryText: "Was übrig bleibt, verjährt zwei Jahre nach dem Ende des Urlaubsjahres." },
  CH: { weeks: 4, carryUntil: (y) => `${y + 4}-12-31`, law: "Obligationenrecht", carryText: "Was übrig bleibt, verjährt nach fünf Jahren." },
};

export type Vacation = {
  year: number;
  /** Anspruch dieses Jahr, nach Teilzeit und Eintritt. */
  entitlement: number;
  /** Anspruch für ein ganzes Jahr. */
  full: number;
  carry: number;
  carryUntil?: string;
  /** Genommen und geplant zusammen (genehmigt). */
  approvedDays: number;
  taken: number;
  planned: number;
  pendingDays: number;
  remaining: number;
  weekDays: number;
  /** Gesetzlicher Mindesturlaub für ein ganzes Jahr bei diesen Arbeitstagen. */
  legal: number;
  /** Hat die Leitung (oder der Vertrag) die Tage festgelegt? Sonst gilt das Gesetz, bis sie bestätigt sind. */
  confirmed: boolean;
  /** Volle Monate im Eintrittsjahr, sonst fehlt der Wert. */
  months?: number;
  /** Rest des Vorjahres, den die Leitung noch übernehmen kann. */
  lastYearLeft?: number;
  rules: string[];
};

/** Eigene Arbeitstage aus dem Vertrag, sonst die der Firma. */
export function ownWorkdays(company: number[], terms?: EmployeeTerms | null): number[] {
  const own = Object.entries(terms?.weeklyTarget || {}).filter(([, v]) => Number(v) > 0).map(([k]) => Number(k));
  return own.length ? own : company;
}

/** Die Tage, die wirklich Urlaub kosten. */
export function vacationDates(a: { from: string; to: string }, workdays: number[], region: Region, sick: Set<string> = new Set()): string[] {
  return eachDate(a.from, a.to).filter((d) => workdays.includes(weekdayOf(d)) && !holidaysOf(Number(d.slice(0, 4)), region).has(d) && !sick.has(d));
}

export function vacationFor(opts: { absences: Absence[]; user: StoredUser; companyWorkdays: number[]; region: Region; terms?: EmployeeTerms | null; today: string; year?: number }): Vacation {
  const { user, region, terms, today } = opts;
  const year = opts.year || Number(today.slice(0, 4));
  const law = VACATION[region.country];
  const mine = opts.absences.filter((a) => a.userEmail.toLowerCase() === user.email.toLowerCase());
  const workdays = ownWorkdays(opts.companyWorkdays, terms);
  const n = Math.min(6, Math.max(1, workdays.length));
  const set = terms?.vacationDays ?? user.vacationDays;
  const legal = law.weeks * n;
  const full = typeof set === "number" && set >= 0 && set <= 366 ? Math.round(set) : legal;
  const start = user.startDate && /^\d{4}-\d{2}-\d{2}/.test(user.startDate) ? user.startDate.slice(0, 10) : "";

  let entitlement = full;
  let months: number | undefined;
  if (start && Number(start.slice(0, 4)) === year) {
    const m = Number(start.slice(5, 7));
    months = 12 - m + (start.slice(8, 10) === "01" ? 1 : 0);
    // Ein halber Tag wird aufgerundet. Start bis Ende Juni: volle gesetzliche Wochen.
    entitlement = Math.round((full / 12) * months);
    if (region.country === "DE" && m <= 6) entitlement = Math.max(entitlement, Math.min(full, legal));
  } else if (start && Number(start.slice(0, 4)) > year) entitlement = 0;

  const sick = new Set(mine.filter((a) => a.kind === "krank" && a.status === "genehmigt").flatMap((a) => eachDate(a.from, a.to)));
  const datesOf = (status: Absence["status"], y: number) => mine.filter((a) => a.kind === "urlaub" && a.status === status).flatMap((a) => vacationDates(a, workdays, region, sick)).filter((d) => d.startsWith(String(y)));
  const approved = datesOf("genehmigt", year);
  const pendingDays = datesOf("beantragt", year).length;
  const taken = approved.filter((d) => d <= today).length;

  // Übernommener Rest. Er verfällt nie von selbst: das geht rechtlich nur, wenn die
  // Leitung rechtzeitig erinnert hat. Streichen kann ihn nur die Leitung.
  const given = user.vacationCarry?.year === year ? user.vacationCarry.days : 0;
  const until = law.carryUntil(year);
  const carry = given;

  const before = datesOf("genehmigt", year - 1).length;
  const lastYearLeft = !given && before > 0 && today.slice(0, 4) === String(year) && Number(today.slice(5, 7)) <= 3 ? Math.max(0, full - before) : undefined;
  const rules = [
    set === undefined ? `${full} Tage sind der gesetzliche Mindesturlaub (${law.law}): ${law.weeks} Wochen mal ${n} ${n === 1 ? "Arbeitstag" : "Arbeitstage"}. Steht im Vertrag mehr, legt die Leitung es hier fest.` : `${full} Tage im Jahr, von der Leitung festgelegt.${full < legal ? ` Gesetzlich sind mindestens ${legal} Tage.` : ""}`,
    n < 5 ? `Gerechnet mit ${n} ${n === 1 ? "Arbeitstag" : "Arbeitstagen"} pro Woche. Freie Tage kosten nichts.` : "Nur Arbeitstage zählen, Wochenenden nicht.",
    "Feiertage kosten keinen Urlaubstag. Wer im Urlaub krank wird und es belegt, bekommt die Tage zurück.",
    months !== undefined ? `Im ersten Jahr gibt es für jeden vollen Monat ein Zwölftel, hier ${months} Monate.` : "Wer im Jahr neu anfängt, bekommt für jeden vollen Monat ein Zwölftel.",
    law.carryText,
  ];
  return { year, entitlement, full, carry, ...(given ? { carryUntil: until } : {}), approvedDays: approved.length, taken, planned: approved.length - taken, pendingDays, remaining: entitlement + carry - approved.length, weekDays: n, legal, confirmed: set !== undefined, ...(months !== undefined ? { months } : {}), ...(lastYearLeft ? { lastYearLeft } : {}), rules };
}
