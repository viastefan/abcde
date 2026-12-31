import { breakFor, RULES } from "./region";
import { shiftsAt } from "./workdata";
import { berlinDateStr } from "./planist";
import { absencePrefix } from "./planning";
import { getJson, listJson, putJson } from "./store";
import {
  DEFAULT_VACATION_DAYS,
  weekdayOf,
  type Absence,
  type EmployeeTerms,
  type MonthLock,
  type PlanningSettings,
  type Shift,
  type StoredUser,
} from "./types";
import { addDays } from "./assignment";

/**
 * Stundenzettel-Ausbau (Integrationsplan Phase 5, Kimai als
 * Verhaltens-Vorbild — Clean-Room-Nachbau, kein AGPL-Code):
 * (a) EmployeeTerms: Vertrags-Soll je Wochentag, effective-dated.
 * (b) WorkdayEval: eigene ArbZG-Pausen-Engine — bewertete Zeit ist
 *     eine eigene, nachvollziehbare Größe; Pausenabzug =
 *     max(gestempelte anerkannte Pause, gesetzlich erforderliche),
 *     die Ergänzung wird per Flag ausgewiesen (kein stilles Kürzen).
 * (c) MonthLock: Monatsabschluss mit eingefrorenem Stand; ein Lock
 *     sperrt alle Vormonate mit (Kaskade), Reopen hebt Folgemonate auf.
 */
const termsPrefix = (companyId: string, email: string) =>
  `tmax/terms/${companyId}/${encodeURIComponent(email.toLowerCase())}/`;
const lockPrefix = (companyId: string) => `tmax/month-locks/${companyId}/`;
const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

export async function listTerms(companyId: string, email: string): Promise<EmployeeTerms[]> {
  const all = await listJson<EmployeeTerms>(termsPrefix(companyId, email));
  return all.sort((a, b) => a.validFrom.localeCompare(b.validFrom));
}

/** Gültige Terms für ein Datum: jüngster Stand mit validFrom ≤ Monat. */
export async function termsFor(
  companyId: string,
  email: string,
  date: string,
): Promise<EmployeeTerms | null> {
  const all = await listTerms(companyId, email);
  const month = `${date.slice(0, 7)}-01`;
  const valid = all.filter((t) => t.validFrom <= month);
  if (valid.length) return valid[valid.length - 1];
  // Fallback: Urlaubskonto des Kontos bleibt die Basis (Plan).
  return null;
}

export async function saveTerms(terms: EmployeeTerms): Promise<void> {
  await putJson(`${termsPrefix(terms.companyId, terms.userEmail)}${terms.validFrom}.json`, terms);
}

export function vacationDaysOf(user: StoredUser, terms: EmployeeTerms | null): number {
  return terms?.vacationDays ?? user.vacationDays ?? DEFAULT_VACATION_DAYS;
}

/* ── Pausen-Engine ──────────────────────────────────────────────── */
/** Gesetzlich erforderliche Pause, je Land (lib/region.ts). */
export const requiredBreakMinutes = breakFor;

export type DayEval = {
  date: string;
  userEmail: string;
  grossMinutes: number;
  stampedBreakMinutes: number;
  requiredBreakMinutes: number;
  appliedBreakMinutes: number;
  netMinutes: number;
  targetMinutes: number;
  balanceMinutes: number;
  flags: ("break-too-short" | "over-10h" | "rest-under-11h")[];
  absenceKind?: Absence["kind"];
  absenceCreditMinutes: number;
  /** Ursprüngliches Tages-Soll vor Fehlzeiten-Anrechnung (für die Fehlzeiten-Summe). */
  absenceFullTargetMinutes: number;
};

export function evaluateDay(opts: {
  date: string;
  userEmail: string;
  shifts: Shift[];
  terms: EmployeeTerms | null;
  absence?: Absence | null;
  settings: PlanningSettings;
}): DayEval {
  const dayShifts = opts.shifts.filter(
    (s) => berlinDateStr(s.startAt) === opts.date && s.status === "done",
  );
  let workMs = 0;
  let breakCountedMs = 0;
  let firstStart = Infinity;
  let lastEnd = 0;
  for (const s of dayShifts) {
    const start = new Date(s.startAt).getTime();
    const end = s.endAt ? new Date(s.endAt).getTime() : start;
    firstStart = Math.min(firstStart, start);
    lastEnd = Math.max(lastEnd, end);
    let breakMs = 0;
    for (const b of s.breaks || []) {
      if (!b.endAt) continue;
      const d = new Date(b.endAt).getTime() - new Date(b.startAt).getTime();
      if (d > 0) breakMs += d;
      // Nur Stücke ≥ 15 Min. zählen auf die gesetzliche Pause (ArbZG §4).
      if (d >= 15 * 60000) breakCountedMs += d;
    }
    workMs += Math.max(0, end - start - breakMs);
  }
  const workMinutes = Math.round(workMs / 60000);
  const stampedBreakMinutes = Math.round(breakCountedMs / 60000);
  const required = requiredBreakMinutes(workMinutes, opts.settings.country);
  const applied = Math.max(stampedBreakMinutes, required);
  const extraDeduction = Math.max(0, required - stampedBreakMinutes);
  let net = Math.max(0, workMinutes - extraDeduction);
  // Rundung der Dauer (Firmen-Einstellung, Standard 5 Min., closest).
  const rounding = opts.settings.roundingDurationMinutes;
  if (rounding > 0 && net > 0) net = Math.round(net / rounding) * rounding;

  const grossMinutes =
    firstStart !== Infinity ? Math.round((lastEnd - firstStart) / 60000) : 0;

  // Soll aus den Terms; Fehlzeiten-Modus „reduzieren" (DE-Standard):
  // Urlaub/Feiertag → Soll 0; Krank füllt nur bis zum Soll auf.
  let target = opts.terms?.weeklyTarget[weekdayOf(opts.date)] || 0;
  const fullTarget = target;
  let credit = 0;
  const absence = opts.absence || undefined;
  if (absence) {
    if (opts.settings.absenceMode === "reduzieren") {
      if (absence.kind === "urlaub" || absence.kind === "sonstiges") {
        target = 0;
      } else if (absence.kind === "krank") {
        credit = Math.max(0, target - net);
      }
    } else {
      // kompensieren: Fehlzeit gilt als gearbeitet.
      credit = target;
      target = 0;
    }
  }
  const flags: DayEval["flags"] = [];
  if (stampedBreakMinutes < required && workMinutes > 0) flags.push("break-too-short");
  // Die Grenze je Tag kommt aus dem Land der Firma (10, 12 oder 12,5 Stunden), der Name der Marke ist älter.
  if (net > RULES[opts.settings.country || "DE"].dayMax * 60) flags.push("over-10h");
  return {
    date: opts.date,
    userEmail: opts.userEmail,
    grossMinutes,
    stampedBreakMinutes,
    requiredBreakMinutes: required,
    appliedBreakMinutes: applied,
    netMinutes: net,
    targetMinutes: target,
    balanceMinutes: net + credit - target,
    flags,
    absenceKind: absence?.kind,
    absenceCreditMinutes: credit,
    absenceFullTargetMinutes: absence ? fullTarget : 0,
  };
}

/* ── Monat: Auswertung + Lock ───────────────────────────────────── */
export async function evaluateMonth(opts: {
  companyId: string;
  user: StoredUser;
  month: string; // YYYY-MM
  settings: PlanningSettings;
}): Promise<{ days: DayEval[]; totals: MonthLock["frozen"][string] }> {
  const shifts = await shiftsAt(opts.companyId, opts.user.email);
  const absences = (await listJson<Absence>(absencePrefix(opts.companyId))).filter(
    (a) => a.userEmail.toLowerCase() === opts.user.email.toLowerCase() && a.status === "genehmigt",
  );
  const terms = await termsFor(opts.companyId, opts.user.email, `${opts.month}-15`);
  const days: DayEval[] = [];
  const [y, m] = opts.month.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  let prevEnd: number | null = null;
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${opts.month}-${String(d).padStart(2, "0")}`;
    const absence = absences.find((a) => a.from <= date && a.to >= date) || null;
    const evalDay = evaluateDay({
      date,
      userEmail: opts.user.email,
      shifts,
      terms,
      absence,
      settings: opts.settings,
    });
    // Ruhezeit über die Tagesgrenze: Ende gestern → Beginn heute.
    const todayFirst = shifts
      .filter((s) => berlinDateStr(s.startAt) === date && s.status === "done")
      .sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
    if (prevEnd !== null && todayFirst) {
      const rest = new Date(todayFirst.startAt).getTime() - prevEnd;
      if (rest < opts.settings.restHours * 3600000) evalDay.flags.push("rest-under-11h");
    }
    const todayLastEnd = shifts
      .filter((s) => berlinDateStr(s.startAt) === date && s.status === "done" && s.endAt)
      .sort((a, b) => (b.endAt || "").localeCompare(a.endAt || ""))[0];
    prevEnd = todayLastEnd?.endAt ? new Date(todayLastEnd.endAt).getTime() : prevEnd;
    days.push(evalDay);
  }
  const totals = {
    targetMinutes: days.reduce((s, d) => s + d.targetMinutes, 0),
    netMinutes: days.reduce((s, d) => s + d.netMinutes, 0),
    balanceMinutes: days.reduce((s, d) => s + d.balanceMinutes, 0),
    absenceMinutes: {
      urlaub: days.filter((d) => d.absenceKind === "urlaub").reduce((s, d) => s + d.absenceFullTargetMinutes, 0),
      krank: days.filter((d) => d.absenceKind === "krank").reduce((s, d) => s + d.absenceCreditMinutes, 0),
      sonstiges: days.filter((d) => d.absenceKind === "sonstiges").reduce((s, d) => s + d.absenceFullTargetMinutes, 0),
    },
    // Zuschläge bleiben Sache des Lohn-Moduls (payroll.ts) — der Lock
    // friert sie aus demselben Stand ein, hier konservativ 0, wenn das
    // Lohn-Modul sie nicht liefert (keine Doppelzählung).
    supplementMinutes: { night: 0, sunday: 0, holiday: 0 },
  };
  return { days, totals };
}

export async function getLock(companyId: string, month: string): Promise<MonthLock | null> {
  return getJson<MonthLock>(`${lockPrefix(companyId)}${month}.json`);
}

export async function listLocks(companyId: string): Promise<MonthLock[]> {
  const all = await listJson<MonthLock>(lockPrefix(companyId));
  return all.sort((a, b) => a.month.localeCompare(b.month));
}

/** Gesperrt ist ein Monat, wenn ein Lock für ihn ODER einen späteren
    Monat existiert (Kaskade: Ein Lock sperrt alle Vormonate mit). */
export async function isMonthLocked(companyId: string, month: string): Promise<boolean> {
  const locks = await listLocks(companyId);
  return locks.some((l) => l.month >= month);
}

export async function lockMonth(opts: {
  companyId: string;
  month: string;
  lockedBy: string;
  users: StoredUser[];
  settings: PlanningSettings;
}): Promise<MonthLock> {
  const frozen: MonthLock["frozen"] = {};
  for (const user of opts.users) {
    const { totals } = await evaluateMonth({
      companyId: opts.companyId,
      user,
      month: opts.month,
      settings: opts.settings,
    });
    frozen[user.email.toLowerCase()] = totals;
  }
  const lock: MonthLock = {
    id: `${opts.companyId}:${opts.month}`,
    companyId: opts.companyId,
    month: opts.month,
    lockedBy: opts.lockedBy,
    lockedAt: new Date().toISOString(),
    frozen,
  };
  await putJson(`${lockPrefix(opts.companyId)}${opts.month}.json`, lock);
  return lock;
}

/** Reopen: hebt diesen und alle Folgemonats-Locks auf (Kaskade
    rückwärts). Der alte Stand bleibt als Historien-Datensatz erhalten
    (Nachvollziehbarkeit wie in der Audit-Kette). */
export async function reopenMonth(opts: {
  companyId: string;
  month: string;
  reopenedBy: string;
  reason?: string;
}): Promise<void> {
  const { deleteJson } = await import("./store");
  const locks = await listLocks(opts.companyId);
  for (const l of locks) {
    if (l.month >= opts.month) {
      await putJson(`${lockPrefix(opts.companyId)}historie-${l.month}-${Date.now()}.json`, {
        ...l,
        reopenedBy: opts.reopenedBy,
        reopenedAt: new Date().toISOString(),
        reopenReason: opts.reason,
      });
      await deleteJson(`${lockPrefix(opts.companyId)}${l.month}.json`);
    }
  }
}

export { addDays };
