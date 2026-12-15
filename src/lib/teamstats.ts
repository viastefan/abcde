/**
 * Team-Auswertung + Lohn-Vorbereitung: fasst Plan (Soll), Arbeitszeiten (Ist)
 * und genehmigte Abwesenheiten je Mitarbeiter und Monat zusammen.
 * Ehrlich eine *Vorbereitung* — kein DATEV-Originalformat, keine Lohnabrechnung.
 */
import { entriesAt, shiftsAt } from "./workdata";
import { effectiveApproved } from "./approval";
import { companyMembers } from "./company";
import { regionOf } from "./region-server";
import { berlinDateStr } from "./planist";
import { listAbsences, listEntries } from "./planning";
import { listJson } from "./store";
import {
  absenceWorkdays,
  companyWorkdays,
  driveMsTotal,
  netMs,
  type Company,
  type Invoice,
  type ScheduleEntry,
  type Shift,
  type StoredUser,
} from "./types";

/** Geplante Minuten eines Einsatzes (0, wenn kein Ende hinterlegt ist). */
function plannedMinutes(e: ScheduleEntry): number {
  if (!e.endTime) return 0;
  const [sh, sm] = e.startTime.split(":").map(Number);
  const [eh, em] = e.endTime.split(":").map(Number);
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : 0;
}

export type TeamRow = {
  email: string;
  name: string;
  plannedMinutes: number;
  workedMinutes: number;
  /** Davon vom Admin freigegebene Minuten (9.4). */
  approvedMinutes: number;
  /** Abgeschlossene Schichten ohne Freigabe-Entscheidung. */
  openShifts: number;
  breakMinutes: number;
  /** Fahrzeit als eigene Kategorie — nicht Teil der Arbeitszeit. */
  driveMinutes: number;
  workDays: number;
  vacationDays: number;
  sickDays: number;
  otherDays: number;
};

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

export function monthBounds(month: string): { start: string; end: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { start: `${month}-01`, end: `${month}-${String(last).padStart(2, "0")}` };
}

export function validMonth(value: string | null): string | null {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return value;
}

export async function teamMonthStats(
  company: Company,
  owner: StoredUser,
  month: string,
): Promise<{ rows: TeamRow[]; invoices: { openCount: number; openSum: number; paidCount: number; paidSum: number } }> {
  const { start, end } = monthBounds(month);
  const workdays = companyWorkdays(company);
  const members = await companyMembers(company.id);
  const people = [owner, ...members.filter((m) => m.email.toLowerCase() !== owner.email.toLowerCase())];
  const absences = await listAbsences(company.id);

  const rows: TeamRow[] = [];
  let openCount = 0;
  let openSum = 0;
  let paidCount = 0;
  let paidSum = 0;

  for (const person of people) {
    const [entries, shifts, invoices] = await Promise.all([
      entriesAt(company.id, person.email),
      shiftsAt(company.id, person.email),
      listJson<Invoice>(`tmax/invoices/${enc(person.email)}/`),
    ]);
    const planned = entries
      .filter((e) => e.date >= start && e.date <= end)
      .reduce((sum, e) => sum + plannedMinutes(e), 0);
    const monthShifts = shifts.filter((s) => {
      const day = berlinDateStr(s.startAt);
      return day >= start && day <= end && s.status === "done" && !s.importBatchId;
    });
    // Ersetzte Originale (Korrektur-Vorgang) zählen nicht doppelt.
    const replaced = new Set(
      monthShifts.filter((s) => s.correctsShiftId && s.approval?.status === "freigegeben").map((s) => s.correctsShiftId!),
    );
    const worked = monthShifts.filter((s) => !replaced.has(s.id)).reduce((sum, s) => sum + netMs(s), 0) / 60000;
    const approved =
      effectiveApproved(monthShifts)
        .reduce((sum, s) => sum + netMs(s), 0) / 60000;
    const openShifts = monthShifts.filter((s) => !s.approval).length;
    const breaks =
      monthShifts.reduce(
        (sum, s) =>
          sum +
          (s.breaks || []).reduce(
            (b, br) => b + (br.endAt ? new Date(br.endAt).getTime() - new Date(br.startAt).getTime() : 0),
            0,
          ),
        0,
      ) / 60000;
    const drives = monthShifts.reduce((sum, s) => sum + driveMsTotal(s), 0) / 60000;
    const workDays = new Set(monthShifts.map((s) => berlinDateStr(s.startAt))).size;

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

    for (const inv of invoices) {
      if (inv.status === "paid") {
        paidCount += 1;
        paidSum += inv.totalGross || 0;
      } else if (inv.status === "open") {
        openCount += 1;
        openSum += inv.totalGross || 0;
      }
    }

    rows.push({
      email: person.email,
      name: person.name,
      plannedMinutes: Math.round(planned),
      workedMinutes: Math.round(worked),
      approvedMinutes: Math.round(approved),
      openShifts,
      breakMinutes: Math.round(breaks),
      driveMinutes: Math.round(drives),
      workDays,
      vacationDays,
      sickDays,
      otherDays,
    });
  }

  return { rows, invoices: { openCount, openSum, paidCount, paidSum } };
}
