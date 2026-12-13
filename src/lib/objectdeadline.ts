/**
 * Fristen-Wächter der Objekt-Akte (13.12.2026): Aus den Vertragsdaten
 * eines Objekts wird gerechnet, bis wann gekündigt werden muss — nie
 * von Hand gepflegt. Rein, ohne Imports, damit es sich direkt mit
 * Node testen lässt (scripts/test-objectdeadline.mjs).
 *
 * Regeln:
 *  - Unbefristet: keine Erinnerung (es gibt kein Laufzeitende).
 *  - Befristet: Laufzeitende = endDate. Mit automatischer Verlängerung
 *    rollt das Ende um renewalMonths weiter, sobald die Kündigungs-
 *    frist des aktuellen Endes verstrichen ist (dann hat sich der
 *    Vertrag verlängert, die nächste Frist zählt).
 *  - Kündigungsfrist: Ende minus Frist (Tage, Wochen, Monate).
 *    Monate werden kalendertreu abgezogen (31.05. − 3 Monate = 28.02.).
 *  - Erinnert wird ab remindDays vor der Frist (Standard 60 Tage).
 */

export type NoticeUnit = "tage" | "wochen" | "monate";

export type DeadlineContract = {
  term?: "unbefristet" | "befristet";
  startDate?: string;
  endDate?: string;
  noticeAmount?: number;
  noticeUnit?: NoticeUnit;
  renewal?: "keine" | "auto";
  renewalMonths?: number;
};

export type Deadline = {
  /** Laufzeitende, zu dem die Frist gehört (YYYY-MM-DD). */
  endDate: string;
  /** Letzter Tag, an dem die Kündigung zugehen muss (YYYY-MM-DD). */
  deadline: string;
  /** Tage von heute bis zur Frist (0 = heute, negativ = verstrichen). */
  daysLeft: number;
  /** auto = ohne Kündigung verlängert sich der Vertrag; ende = Vertrag endet. */
  kind: "auto" | "ende";
  /** true = jetzt erinnern (innerhalb remindDays, Frist noch nicht verstrichen). */
  remind: boolean;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parse(d: string): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

function fmt(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** Monate addieren/abziehen, Tag am Monatsende kalendertreu kappen. */
export function addMonths(date: string, months: number): string {
  const d = parse(date);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(y, m, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return fmt(target);
}

export function addDays(date: string, days: number): string {
  const d = parse(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fmt(d);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / 86400000);
}

/** Letzter Kündigungstag zu einem Laufzeitende. */
export function noticeDeadline(endDate: string, amount: number, unit: NoticeUnit): string {
  const n = Math.max(0, Math.round(amount));
  if (unit === "monate") return addMonths(endDate, -n);
  if (unit === "wochen") return addDays(endDate, -7 * n);
  return addDays(endDate, -n);
}

/**
 * Nächste relevante Frist eines Vertrags oder null (unbefristet,
 * unvollständig, oder Vertrag schon beendet).
 */
export function nextDeadline(c: DeadlineContract | null | undefined, today: string, remindDays = 60): Deadline | null {
  if (!c || c.term !== "befristet") return null;
  if (!c.endDate || !DATE_RE.test(c.endDate) || !DATE_RE.test(today)) return null;
  const amount = typeof c.noticeAmount === "number" && Number.isFinite(c.noticeAmount) ? c.noticeAmount : 0;
  const unit: NoticeUnit = c.noticeUnit || "monate";
  const auto = c.renewal === "auto";
  const step = Math.max(1, Math.round(c.renewalMonths || 12));
  let end = c.endDate;
  let deadline = noticeDeadline(end, amount, unit);
  if (auto) {
    // Frist verstrichen = Vertrag hat sich verlängert → nächste Periode.
    let guard = 0;
    while (deadline < today && guard < 600) {
      end = addMonths(end, step);
      deadline = noticeDeadline(end, amount, unit);
      guard += 1;
    }
  } else if (end < today) {
    return null;
  }
  const daysLeft = daysBetween(today, deadline);
  return {
    endDate: end,
    deadline,
    daysLeft,
    kind: auto ? "auto" : "ende",
    remind: daysLeft >= 0 && daysLeft <= remindDays,
  };
}
