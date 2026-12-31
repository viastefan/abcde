/**
 * Lohn-Export mit Zuschlägen (Bündel 8): Aus den FREIGEGEBENEN Zeiten
 * eines Monats entsteht je Mitarbeiter eine Aufschlüsselung —
 * Arbeitszeit (netto, Pausen und Fahrzeit schon abgezogen) plus die
 * Minuten in den Zuschlags-Kategorien Nacht / Sonntag / Feiertag nach
 * den Regeln der Firma. Kategorien sind unabhängig: Eine Minute kann
 * z. B. Nacht UND Sonntag sein und zählt dann in beiden Spalten.
 *
 * Ehrliche Grenze: Das ist ein Export FÜR das Lohnbüro — keine
 * Lohnabrechnung, keine DATEV-Zertifizierung, keine Steuer-Aussage.
 * Beträge entstehen nur, wenn am Mitarbeiter ein Stundenlohn
 * hinterlegt ist; sonst bleiben es reine Zeiten.
 *
 * Zeitzone der Auswertung ist Europe/Berlin (Arbeitsort-Prinzip),
 * unabhängig von der Server-Zeitzone. Feiertage: die gesetzlichen
 * Feiertage Bayerns (Standort der Betreiber im Raum Landshut) —
 * als berechnete Liste gekennzeichnet, ohne Gewähr.
 */
import { berlinDay, rateOn } from "./wage-terms";
import { shiftsAt } from "./workdata";
import { effectiveApproved } from "./approval";
import { companyMembers } from "./company";
import { listAbsences } from "./planning";
import { listJson } from "./store";
import { monthBounds } from "./teamstats";
import {
  absenceWorkdays,
  breakMsTotal,
  companyPayroll,
  companyWorkdays,
  driveMsTotal,
  type Company,
  type PayrollSettings,
  type Shift,
  type StoredUser,
} from "./types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

/* ── Feiertage (Bayern, berechnet) ───────────────────────────────────── */

import { holidaysOf, addDaysStr } from "./holidays";
import { regionOf } from "./region-server";
import { DEFAULT_REGION, type Region } from "./region";

/* ── Europe/Berlin-Wandzeit ──────────────────────────────────────────── */

const berlinFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

type BerlinParts = { y: number; mo: number; d: number; minutesOfDay: number; dateStr: string };

function berlinParts(ms: number): BerlinParts {
  const parts = berlinFmt.formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
  const y = get("year");
  const mo = get("month");
  const d = get("day");
  const minutesOfDay = get("hour") * 60 + get("minute");
  return {
    y,
    mo,
    d,
    minutesOfDay,
    dateStr: `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
  };
}

/** UTC-Zeitpunkt des Berliner Tagesbeginns (00:00 Europe/Berlin). */
function berlinDayStartUtcMs(y: number, mo: number, d: number): number {
  let guess = Date.UTC(y, mo - 1, d, 0, 0, 0);
  for (let i = 0; i < 3; i++) {
    const p = berlinParts(guess);
    const wallMs = Date.UTC(p.y, p.mo - 1, p.d) + p.minutesOfDay * 60000;
    const diff = Date.UTC(y, mo - 1, d) - wallMs;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

function timeToMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function isNightMinute(minuteOfDay: number, settings: PayrollSettings): boolean {
  const from = timeToMin(settings.nightFrom);
  const to = timeToMin(settings.nightTo);
  if (from === to) return false;
  if (from < to) return minuteOfDay >= from && minuteOfDay < to;
  return minuteOfDay >= from || minuteOfDay < to; // Fenster über Mitternacht
}

/* ── Arbeits-Intervalle einer Schicht ────────────────────────────────── */

type Interval = [number, number];

function subtractInterval(base: Interval, cut: Interval): Interval[] {
  const [a, b] = base;
  const [c, d] = cut;
  if (d <= a || c >= b) return [base];
  const out: Interval[] = [];
  if (c > a) out.push([a, Math.min(c, b)]);
  if (d < b) out.push([Math.max(d, a), b]);
  return out.filter(([x, y]) => y > x);
}

/** Netto-Arbeitsintervalle: Schicht-Spanne minus Pausen minus Fahrzeit. */
export function workedIntervals(shift: Shift): Interval[] {
  if (!shift.endAt) return [];
  let intervals: Interval[] = [[new Date(shift.startAt).getTime(), new Date(shift.endAt).getTime()]];
  const cuts: Interval[] = [];
  for (const br of shift.breaks || []) {
    if (br.endAt) cuts.push([new Date(br.startAt).getTime(), new Date(br.endAt).getTime()]);
  }
  for (const dr of shift.drives || []) {
    if (dr.endAt) cuts.push([new Date(dr.startAt).getTime(), new Date(dr.endAt).getTime()]);
  }
  for (const cut of cuts) {
    intervals = intervals.flatMap((iv) => subtractInterval(iv, cut));
  }
  return intervals.filter(([a, b]) => b > a);
}

/* ── Kategorisierung ─────────────────────────────────────────────────── */

export type MinuteSplit = { total: number; night: number; sunday: number; holiday: number; early: number };

/** Im Früh-Fenster? Nur wenn die Firma einen Früh-Zuschlag eingestellt hat. */
function isEarlyMinute(minuteOfDay: number, settings: PayrollSettings): boolean {
  if (!(settings.earlyPct > 0)) return false;
  const from = timeToMin(settings.earlyFrom);
  const to = timeToMin(settings.earlyTo);
  if (from === to) return false;
  if (from < to) return minuteOfDay >= from && minuteOfDay < to;
  return minuteOfDay >= from || minuteOfDay < to;
}

/**
 * Minuten je Kategorie für eine Menge Arbeits-Intervalle. Läuft in
 * Wandzeit-Segmenten (Tagesgrenze + Nacht-Fenster-Grenzen), nicht
 * minute-für-minute — schnell auch für ganze Monate.
 */
export function categorizeIntervals(intervals: Interval[], settings: PayrollSettings, region: Region = DEFAULT_REGION): MinuteSplit {
  const split: MinuteSplit = { total: 0, night: 0, sunday: 0, holiday: 0, early: 0 };
  const bounds = [timeToMin(settings.nightFrom), timeToMin(settings.nightTo), ...(settings.earlyPct > 0 ? [timeToMin(settings.earlyFrom), timeToMin(settings.earlyTo)] : []), 1440];
  for (const [a, b] of intervals) {
    let cursor = a;
    while (cursor < b) {
      const p = berlinParts(cursor);
      const nextDate = addDaysStr(p.dateStr, 1);
      const [ny, nmo, nd] = nextDate.split("-").map(Number);
      const dayEnd = berlinDayStartUtcMs(ny, nmo, nd);
      const segEnd = Math.min(b, dayEnd > cursor ? dayEnd : b);
      const [yy, mm, dd] = p.dateStr.split("-").map(Number);
      const isSunday = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay() === 0;
      const isHoliday = holidaysOf(yy, region).has(p.dateStr);
      let wallMin = p.minutesOfDay;
      let cur = cursor;
      while (cur < segEnd) {
        const early = isEarlyMinute(wallMin, settings);
        const night = !early && isNightMinute(wallMin, settings);
        const nextBound = bounds.filter((x) => x > wallMin).sort((x, y) => x - y)[0];
        const stepEnd = nextBound === undefined ? segEnd : Math.min(segEnd, cur + (nextBound - wallMin) * 60000);
        const mins = (stepEnd - cur) / 60000;
        if (mins > 0) {
          split.total += mins;
          if (night) split.night += mins;
          if (early) split.early += mins;
          if (isSunday) split.sunday += mins;
          if (isHoliday) split.holiday += mins;
        }
        cur = stepEnd;
        if (nextBound !== undefined) wallMin = nextBound >= 1440 ? 0 : nextBound;
        if (stepEnd <= cur && nextBound === undefined) break; // Sicherheitsnetz
        if (cur >= segEnd) break;
      }
      cursor = segEnd;
    }
  }
  split.total = Math.round(split.total);
  split.night = Math.round(split.night);
  split.early = Math.round(split.early);
  split.sunday = Math.round(split.sunday);
  split.holiday = Math.round(split.holiday);
  return split;
}

/* ── Monats-Aggregation ──────────────────────────────────────────────── */

export type PayrollRow = {
  email: string;
  name: string;
  employmentKind?: string;
  hourlyRate?: number;
  /** Galten im Monat mehrere Sätze: wie viel Zeit zu welchem. */
  rates?: { rate: number; minutes: number }[];
  /** Freigegebene, abgeschlossene Schichten im Monat (Basis des Exports). */
  shiftsApproved: number;
  /** Abgeschlossene Schichten ohne Freigabe — NICHT im Export enthalten. */
  shiftsOpen: number;
  totalMinutes: number;
  breakMinutes: number;
  driveMinutes: number;
  nightMinutes: number;
  sundayMinutes: number;
  holidayMinutes: number;
  /** Beträge nur, wenn ein Stundenlohn hinterlegt ist. */
  baseAmount?: number;
  nightAmount?: number;
  /** Frühschicht: Minuten im Früh-Fenster und ihr Zuschlag (nur wenn eingestellt). */
  earlyMinutes?: number;
  earlyAmount?: number;
  sundayAmount?: number;
  holidayAmount?: number;
  totalAmount?: number;
  /** Davon aufgerundet (Kulanz), in totalMinutes enthalten. */
  goodwillMinutes?: number;
  vacationDays: number;
  sickDays: number;
  otherDays: number;
  /** Davon Korrektur-Vorgänge (ersetzen freigegebene Originale). */
  corrections?: number;
};

const round2 = (v: number) => Math.round(v * 100) / 100;

export async function payrollMonth(
  company: Company,
  owner: StoredUser,
  month: string,
): Promise<{ rows: PayrollRow[]; settings: PayrollSettings }> {
  const settings = companyPayroll(company);
  const { start, end } = monthBounds(month);
  const workdays = companyWorkdays(company);
  const members = await companyMembers(company.id);
  // Inhaber immer aus der Firma lesen (Sicherheits-Runde): exportierte
  // ein beigetretener Admin, fehlte sonst der echte Inhaber im Lohn-Export.
  const { findUser } = await import("./auth");
  const realOwner =
    owner.email.toLowerCase() === company.ownerEmail.toLowerCase()
      ? owner
      : (await findUser(company.ownerEmail)) || owner;
  const people = [
    realOwner,
    ...members.filter((m) => m.email.toLowerCase() !== realOwner.email.toLowerCase()),
  ];
  const absences = await listAbsences(company.id);

  const rows: PayrollRow[] = [];
  for (const person of people) {
    const shifts = await shiftsAt(company.id, person.email);
    const monthShifts = shifts.filter((s) => {
      const day = berlinParts(new Date(s.startAt).getTime()).dateStr;
      return day >= start && day <= end && s.status === "done";
    });
    // Nur freigegebene Zeiten — eine freigegebene Korrektur ersetzt ihr
    // Original (Sicherheits-Runde, lib/approval.effectiveApproved).
    const approved = effectiveApproved(monthShifts);
    const split = categorizeIntervals(approved.flatMap(workedIntervals), settings, regionOf(company));
    // Kulanz der Leitung (auf die volle Stunde): bezahlt, ohne Zuschlag.
    const goodwillMinutes = approved.reduce((sum, s) => sum + (s.goodwill?.minutes || 0), 0);
    split.total += goodwillMinutes;
    const breakMinutes = Math.round(approved.reduce((sum, s) => sum + breakMsTotal(s), 0) / 60000);
    const driveMinutes = Math.round(approved.reduce((sum, s) => sum + driveMsTotal(s), 0) / 60000);

    let vacationDays = 0;
    let sickDays = 0;
    let otherDays = 0;
    for (const a of absences) {
      if (a.userEmail.toLowerCase() !== person.email.toLowerCase() || a.status !== "genehmigt") continue;
      if (a.to < start || a.from > end) continue;
      const clipped = { from: a.from < start ? start : a.from, to: a.to > end ? end : a.to };
      const days = absenceWorkdays(clipped, workdays, a.kind === "urlaub" ? regionOf(company) : undefined);
      if (a.kind === "urlaub") vacationDays += days;
      else if (a.kind === "krank") sickDays += days;
      else otherDays += days;
    }

    // Je Schicht zählt der Satz, der an ihrem Tag galt (lib/wage-terms.ts).
    const region = regionOf(company);
    const byRate = new Map<number, Shift[]>();
    let unrated = 0;
    for (const s of approved) {
      const r = rateOn(person.payroll, berlinParts(new Date(s.startAt).getTime()).dateStr);
      if (r) byRate.set(r, [...(byRate.get(r) || []), s]);
      else unrated += 1;
    }
    const today = berlinDay();
    const rate = rateOn(person.payroll, end < today ? end : today);
    const hasRate = !!rate && unrated === 0;
    const sums = { base: 0, night: 0, sunday: 0, holiday: 0, early: 0 };
    const rates: { rate: number; minutes: number }[] = [];
    for (const [r, list] of byRate) {
      const part = byRate.size === 1 ? split : categorizeIntervals(list.flatMap(workedIntervals), settings, region);
      const minutes = byRate.size === 1 ? split.total : part.total + list.reduce((sum, s) => sum + (s.goodwill?.minutes || 0), 0);
      rates.push({ rate: r, minutes });
      sums.base += (minutes / 60) * r;
      sums.night += ((part.night / 60) * r * settings.nightPct) / 100;
      sums.early += ((part.early / 60) * r * settings.earlyPct) / 100;
      sums.sunday += ((part.sunday / 60) * r * settings.sundayPct) / 100;
      sums.holiday += ((part.holiday / 60) * r * settings.holidayPct) / 100;
    }
    const amounts = hasRate
      ? { baseAmount: round2(sums.base), nightAmount: round2(sums.night), ...(sums.early > 0 ? { earlyAmount: round2(sums.early) } : {}), sundayAmount: round2(sums.sunday), holidayAmount: round2(sums.holiday) }
      : {};
    const totalAmount = hasRate ? round2(round2(sums.base) + round2(sums.night) + round2(sums.early) + round2(sums.sunday) + round2(sums.holiday)) : undefined;

    rows.push({
      email: person.email,
      name: person.name,
      employmentKind: person.payroll?.employmentKind,
      hourlyRate: hasRate ? (rates.length === 1 ? rates[0].rate : rate) : undefined,
      ...(hasRate && rates.length > 1 ? { rates } : {}),
      shiftsApproved: approved.length,
      shiftsOpen: monthShifts.filter((s) => s.approval?.status !== "freigegeben").length,
      corrections: approved.filter((s) => s.correction).length,
      totalMinutes: split.total,
      breakMinutes,
      driveMinutes,
      nightMinutes: split.night,
      ...(split.early > 0 ? { earlyMinutes: split.early } : {}),
      sundayMinutes: split.sunday,
      holidayMinutes: split.holiday,
      ...amounts,
      ...(totalAmount !== undefined ? { totalAmount } : {}),
      ...(goodwillMinutes ? { goodwillMinutes } : {}),
      vacationDays,
      sickDays,
      otherDays,
    });
  }
  return { rows, settings };
}
