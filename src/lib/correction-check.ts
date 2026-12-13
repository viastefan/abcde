/**
 * Prüfung eines Zeit-Nachtrags (13.12.2026, Stefan: „weil es nicht
 * automatisch freigegeben wird — da setzen wir die KI ein").
 *
 * Gesetz: Regeln rechnet der Code, die KI deutet nur. Gerechnet werden
 * Planabgleich, Überschneidung mit erfassten Zeiten und offenen Nachträgen,
 * Alter, Länge, Pausen nach Arbeitszeitgesetz (§ 4) und wie oft jemand
 * zuletzt nachgetragen hat. Die KI liest nur den Grund und sagt, ob er
 * nachvollziehbar ist. Frei gibt sie nur, wenn JEDE Regel passt — sonst
 * entscheidet weiter die Leitung, mit den Gründen als Sätzen daneben.
 * Korrekturen schon freigegebener Schichten gehen nie automatisch durch.
 */
import { correctionRange, correctionGrossMinutes } from "./corrections";
import { berlinWallMs } from "./planist";
import type { CorrectionCheck, ScheduleEntry, Shift, TimeCorrection } from "./types";

export const AUTO_MAX_AGE_DAYS = 7;
export const AUTO_MAX_PER_30_DAYS = 4;
const START_TOLERANCE_MIN = 30;
const END_TOLERANCE_MIN = 45;

export function berlinToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(now);
}

function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

function overlaps(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && b0 < a1;
}

export type RuleInput = {
  correction: Pick<TimeCorrection, "id" | "date" | "startTime" | "endTime" | "breakMinutes" | "label" | "correctsShiftId">;
  shifts: Shift[];
  schedule: ScheduleEntry[];
  /** Alle Nachträge derselben Person (auch der geprüfte selbst darf darin stehen). */
  corrections: TimeCorrection[];
  today: string;
};

export type RuleResult = { pass: boolean; good: string[]; issues: string[]; planned?: string };

/** Reine Regel-Prüfung, ohne Modell und ohne Speicher (getestet über die Route). */
export function ruleCheck(input: RuleInput): RuleResult {
  const { correction: c, today } = input;
  const good: string[] = [];
  const issues: string[] = [];
  const { startAt, endAt } = correctionRange(c);
  const s0 = new Date(startAt).getTime();
  const s1 = new Date(endAt).getTime();
  const gross = correctionGrossMinutes(c);
  const net = Math.max(0, gross - (c.breakMinutes || 0));

  if (c.correctsShiftId) issues.push("Ändert eine schon freigegebene Schicht, das prüft immer die Leitung.");

  // Planabgleich: ein Einsatz am selben Tag mit passender Zeit.
  const sameDay = input.schedule.filter((e) => e.date === c.date);
  let planned: string | undefined;
  const match = sameDay.find((e) => {
    const startOk = Math.abs(toMin(e.startTime) - toMin(c.startTime)) <= START_TOLERANCE_MIN;
    if (!startOk) return false;
    if (!e.endTime) return gross <= 10 * 60;
    const planEnd = berlinWallMs(e.endTime <= e.startTime ? shiftDate(e.date) : e.date, e.endTime);
    return Math.abs(planEnd - s1) <= END_TOLERANCE_MIN * 60_000;
  });
  if (match) {
    planned = `${match.startTime}${match.endTime ? `–${match.endTime}` : ""} Uhr, ${match.label || match.title}`;
    good.push(`Passt zum Plan: ${planned}.`);
  } else if (sameDay.length) {
    const e = sameDay[0];
    issues.push(`Weicht vom Plan ab (geplant ${e.startTime}${e.endTime ? `–${e.endTime}` : ""} Uhr).`);
  } else {
    issues.push("An diesem Tag war kein Einsatz geplant.");
  }

  // Keine doppelte Zeit.
  const clash = input.shifts.find((sh) => {
    if (!sh.endAt && sh.status === "done") return false;
    const a = new Date(sh.startAt).getTime();
    const b = sh.endAt ? new Date(sh.endAt).getTime() : Date.now();
    return overlaps(s0, s1, a, b);
  });
  if (clash) issues.push("Überschneidet sich mit einer schon erfassten Schicht.");
  const twin = input.corrections.find((o) => {
    if (o.id === c.id || o.status === "abgelehnt") return false;
    const r = correctionRange(o);
    return overlaps(s0, s1, new Date(r.startAt).getTime(), new Date(r.endAt).getTime());
  });
  if (twin) issues.push("Für diese Zeit gibt es schon einen Nachtrag.");
  if (!clash && !twin) good.push("Keine Überschneidung mit erfassten Zeiten.");

  // Alter.
  const age = daysBetween(c.date, today);
  if (age > AUTO_MAX_AGE_DAYS) issues.push(`Liegt ${age} Tage zurück, mehr als ${AUTO_MAX_AGE_DAYS} Tage.`);
  else good.push(age === 0 ? "Von heute." : age === 1 ? "Von gestern." : `Vor ${age} Tagen.`);

  // Länge und Pausen (ArbZG § 4: über 6 Std. 30 Min., über 9 Std. 45 Min.).
  if (gross > 10 * 60) issues.push("Länger als 10 Stunden.");
  const needBreak = net > 9 * 60 ? 45 : net > 6 * 60 ? 30 : 0;
  if ((c.breakMinutes || 0) < needBreak) issues.push(`Bei dieser Länge sind mindestens ${needBreak} Minuten Pause vorgeschrieben.`);

  // Häufigkeit.
  const recent = input.corrections.filter(
    (o) => o.id !== c.id && o.status !== "abgelehnt" && daysBetween(o.createdAt.slice(0, 10), today) <= 30,
  ).length;
  if (recent >= AUTO_MAX_PER_30_DAYS) issues.push(`Schon ${recent} Nachträge in den letzten 30 Tagen.`);

  return { pass: issues.length === 0, good, issues, planned };
}

function shiftDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Ergebnis für den Speicher: Regeln plus (optional) die Einschätzung der KI. */
export function toCheck(rules: RuleResult, ai: { ok: boolean; sentence: string } | null, autoEnabled: boolean): CorrectionCheck {
  const aiOk = ai ? ai.ok : true;
  const auto = autoEnabled && rules.pass && aiOk;
  const reasons = rules.pass ? [...rules.good] : [...rules.issues];
  if (ai && !ai.ok) reasons.push(`Grund unklar: ${ai.sentence}`);
  return {
    verdict: rules.pass && aiOk ? "passt" : "pruefen",
    auto,
    reasons,
    planned: rules.planned,
    ai: ai?.sentence,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Einsätze aus dem Plan, zu denen noch keine Zeit erfasst ist (letzte
 * 7 Tage, bis gestern bzw. heute schon vorbei) — als Vorschlag zum Nachtragen.
 */
export function missingFromPlan(input: { shifts: Shift[]; schedule: ScheduleEntry[]; corrections: TimeCorrection[]; now?: Date }): ScheduleEntry[] {
  const now = input.now ?? new Date();
  const today = berlinToday(now);
  return input.schedule
    .filter((e) => {
      const age = daysBetween(e.date, today);
      if (age < 0 || age > AUTO_MAX_AGE_DAYS) return false;
      const start = berlinWallMs(e.date, e.startTime);
      const end = e.endTime ? berlinWallMs(e.endTime <= e.startTime ? shiftDate(e.date) : e.date, e.endTime) : start + 60 * 60_000;
      if (end > now.getTime()) return false;
      const hasShift = input.shifts.some((sh) => {
        const a = new Date(sh.startAt).getTime();
        const b = sh.endAt ? new Date(sh.endAt).getTime() : now.getTime();
        return overlaps(start - 60 * 60_000, end + 60 * 60_000, a, b);
      });
      if (hasShift) return false;
      return !input.corrections.some((o) => o.status !== "abgelehnt" && o.date === e.date && Math.abs(toMin(o.startTime) - toMin(e.startTime)) <= 90);
    })
    .sort((a, b) => (b.date + b.startTime).localeCompare(a.date + a.startTime))
    .slice(0, 3);
}
