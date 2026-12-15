/**
 * Löhne: Vertrag, Freigabe mit Beweis, Auszahlung (Stefan, 14.12.2026 —
 * „Löhne in der App dokumentieren, auszahlen möglich machen mit Beweis,
 * Freigabe, Einkünfte in der App sehen je nach Vertrag, der in der App
 * unterschrieben oder manuell eingegeben wurde").
 *
 * Kreislauf: Arbeitsvertrag (Stundenlohn, Art) → freigegebene Zeiten des
 * Monats (lib/payroll.payrollMonth, Zuschläge inklusive) → die Leitung
 * gibt den Monatslohn frei (Abdruck aller enthaltenen Schichten als
 * Prüfsumme im Protokoll) → sie markiert die Auszahlung (Weg, Datum,
 * Verwendungszweck) → die Person sieht Betrag, Stand und Beweis.
 *
 * Ehrliche Grenze: Beträge sind BRUTTO aus Zeiten × Stundenlohn plus
 * Zuschlägen. Steuern und Sozialabgaben rechnet das Lohnbüro; Schifta
 * bewegt kein Geld, sondern dokumentiert, wer wann was freigab und
 * auszahlte. Alles hier ist deterministisch, nie von der KI.
 */
import { viewAs } from "./employers";
import { findUser, saveUser } from "./auth";
import { payrollMonth, type PayrollRow } from "./payroll";
import { recordDigest } from "./protocol";
import { getJson, listJson, putJson } from "./store";
import type { Company, StoredUser } from "./types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

/* ── Arbeitsvertrag ──────────────────────────────────────────────────── */

export type EmploymentStatus = "angeboten" | "unterschrieben" | "manuell";

export type Employment = {
  email: string;
  companyId: string;
  hourlyRate: number;
  kind: string;
  hoursPerWeek?: number;
  startDate?: string;
  note?: string;
  status: EmploymentStatus;
  /** Wer den Vertrag angelegt hat und wann. */
  byEmail: string;
  byName: string;
  at: string;
  /** Unterschrift in der App: getippter Name, Zeitpunkt, Prüfsumme der Bedingungen. */
  signedName?: string;
  signedAt?: string;
  termsDigest: string;
};

const employmentPath = (cid: string, email: string) => `tmax/employment/${cid}/${enc(email)}.json`;

export function employmentTerms(e: Pick<Employment, "hourlyRate" | "kind" | "hoursPerWeek" | "startDate" | "companyId" | "email">) {
  return {
    companyId: e.companyId,
    email: e.email.toLowerCase(),
    hourlyRate: e.hourlyRate,
    kind: e.kind,
    hoursPerWeek: e.hoursPerWeek ?? null,
    startDate: e.startDate ?? null,
  };
}

export async function getEmployment(cid: string, email: string): Promise<Employment | null> {
  return getJson<Employment>(employmentPath(cid, email));
}

export async function listEmployments(cid: string): Promise<Employment[]> {
  return listJson<Employment>(`tmax/employment/${cid}/`);
}

/** Gültig für den Lohn ist ein Vertrag erst, wenn er unterschrieben oder von Hand eingetragen ist. */
export const employmentActive = (e: Employment | null | undefined) =>
  !!e && (e.status === "unterschrieben" || e.status === "manuell");

/** Wirksame Bedingungen in die Lohn-Stammdaten übernehmen (eine Quelle für die Rechnung). */
async function applyToPayroll(e: Employment) {
  const account = await findUser(e.email);
  const u = account && (viewAs(account, e.companyId) || account);
  if (!u) return;
  const next: StoredUser = { ...u, payroll: { ...(u.payroll || {}), hourlyRate: e.hourlyRate, employmentKind: e.kind } };
  await saveUser(next);
}

export async function saveEmployment(
  company: Company,
  actor: StoredUser,
  input: { email: string; hourlyRate: number; kind: string; hoursPerWeek?: number; startDate?: string; note?: string; mode: "angebot" | "manuell" },
): Promise<Employment> {
  const base = {
    email: input.email.toLowerCase(),
    companyId: company.id,
    hourlyRate: Math.round(input.hourlyRate * 100) / 100,
    kind: input.kind.trim().slice(0, 60) || "Aushilfe",
    hoursPerWeek: input.hoursPerWeek,
    startDate: input.startDate,
  };
  const e: Employment = {
    ...base,
    note: input.note?.trim().slice(0, 300) || undefined,
    status: input.mode === "manuell" ? "manuell" : "angeboten",
    byEmail: actor.email.toLowerCase(),
    byName: actor.name,
    at: new Date().toISOString(),
    termsDigest: recordDigest(employmentTerms(base)),
  };
  await putJson(employmentPath(company.id, e.email), e);
  if (e.status === "manuell") await applyToPayroll(e);
  return e;
}

export async function signEmployment(company: Company, user: StoredUser, typedName: string): Promise<Employment> {
  const cur = await getEmployment(company.id, user.email);
  if (!cur) throw new Error("Für dich liegt noch kein Vertrag vor.");
  if (cur.status !== "angeboten") throw new Error("Dieser Vertrag ist schon gültig.");
  const name = typedName.trim().replace(/\s+/g, " ");
  if (name.length < 3) throw new Error("Bitte schreibe deinen vollen Namen.");
  const want = user.name.trim().toLowerCase().replace(/\s+/g, " ");
  if (want && name.toLowerCase() !== want) throw new Error(`Bitte genau so schreiben, wie dein Name im Konto steht: ${user.name}.`);
  // Die Bedingungen dürfen sich seit dem Angebot nicht geändert haben.
  if (recordDigest(employmentTerms(cur)) !== cur.termsDigest) throw new Error("Der Vertrag wurde geändert. Bitte neu laden.");
  const next: Employment = { ...cur, status: "unterschrieben", signedName: name, signedAt: new Date().toISOString() };
  await putJson(employmentPath(company.id, user.email), next);
  await applyToPayroll(next);
  return next;
}

/* ── Monatslohn: Freigabe und Auszahlung ─────────────────────────────── */

export type PayMethod = "ueberweisung" | "bar" | "lohnbuero";
export const PAY_METHOD_LABEL: Record<PayMethod, string> = {
  ueberweisung: "Überweisung",
  bar: "Bar gegen Quittung",
  lohnbuero: "Über das Lohnbüro",
};

export type WageRecord = {
  month: string;
  email: string;
  name: string;
  /** Brutto in Euro im Moment der Freigabe (eingefroren). */
  amount: number;
  minutes: number;
  shifts: number;
  hourlyRate: number;
  /** Prüfsumme über die enthaltenen Zeilen: beweist, worauf der Betrag beruht. */
  proofDigest: string;
  approvedAt: string;
  approvedBy: string;
  approvedByName: string;
  paidAt?: string;
  paidBy?: string;
  paidByName?: string;
  method?: PayMethod;
  reference?: string;
};

export type WageStatus = "ohne-vertrag" | "offen" | "freigegeben" | "ausgezahlt";

export type WageLine = {
  email: string;
  name: string;
  month: string;
  status: WageStatus;
  /** Laufender Betrag aus den freigegebenen Zeiten (oder der eingefrorene nach Freigabe). */
  amount: number | null;
  minutes: number;
  shifts: number;
  shiftsOpen: number;
  hourlyRate?: number;
  /** Seit der Freigabe kamen Zeiten dazu oder änderten sich. */
  changedSinceApproval?: boolean;
  record?: WageRecord;
  employment?: Employment | null;
};

const wagePath = (cid: string, month: string, email: string) => `tmax/wages/${cid}/${month}/${enc(email)}.json`;

export function rowProof(row: PayrollRow) {
  return recordDigest({
    email: row.email.toLowerCase(),
    minutes: row.totalMinutes,
    night: row.nightMinutes,
    sunday: row.sundayMinutes,
    holiday: row.holidayMinutes,
    shifts: row.shiftsApproved,
    rate: row.hourlyRate ?? null,
    amount: row.totalAmount ?? null,
  });
}

export async function wageLines(company: Company, owner: StoredUser, month: string, onlyEmail?: string): Promise<WageLine[]> {
  const { rows } = await payrollMonth(company, owner, month);
  const records = await listJson<WageRecord>(`tmax/wages/${company.id}/${month}/`);
  const emps = await listEmployments(company.id);
  const out: WageLine[] = [];
  for (const r of rows) {
    if (onlyEmail && r.email.toLowerCase() !== onlyEmail.toLowerCase()) continue;
    const rec = records.find((x) => x.email.toLowerCase() === r.email.toLowerCase());
    const emp = emps.find((x) => x.email.toLowerCase() === r.email.toLowerCase()) || null;
    const hasRate = typeof r.hourlyRate === "number" && r.hourlyRate > 0;
    let status: WageStatus = hasRate ? "offen" : "ohne-vertrag";
    if (rec) status = rec.paidAt ? "ausgezahlt" : "freigegeben";
    out.push({
      email: r.email,
      name: r.name,
      month,
      status,
      amount: rec ? rec.amount : hasRate ? r.totalAmount ?? 0 : null,
      minutes: rec ? rec.minutes : r.totalMinutes,
      shifts: rec ? rec.shifts : r.shiftsApproved,
      shiftsOpen: r.shiftsOpen,
      hourlyRate: rec ? rec.hourlyRate : r.hourlyRate,
      changedSinceApproval: rec ? rec.proofDigest !== rowProof(r) : undefined,
      record: rec,
      employment: emp,
    });
  }
  return out;
}

export async function approveWage(company: Company, owner: StoredUser, actor: StoredUser, month: string, email: string): Promise<WageRecord> {
  const { rows } = await payrollMonth(company, owner, month);
  const r = rows.find((x) => x.email.toLowerCase() === email.toLowerCase());
  if (!r) throw new Error("Diese Person gehört nicht zur Firma.");
  if (!(typeof r.hourlyRate === "number" && r.hourlyRate > 0)) throw new Error("Ohne Stundenlohn gibt es keinen Betrag. Lege zuerst einen Vertrag an.");
  if (r.shiftsApproved === 0) throw new Error("In diesem Monat gibt es noch keine freigegebenen Zeiten.");
  const existing = await getJson<WageRecord>(wagePath(company.id, month, email));
  if (existing?.paidAt) throw new Error("Dieser Lohn ist schon ausgezahlt.");
  const rec: WageRecord = {
    month,
    email: r.email.toLowerCase(),
    name: r.name,
    amount: r.totalAmount ?? 0,
    minutes: r.totalMinutes,
    shifts: r.shiftsApproved,
    hourlyRate: r.hourlyRate,
    proofDigest: rowProof(r),
    approvedAt: new Date().toISOString(),
    approvedBy: actor.email.toLowerCase(),
    approvedByName: actor.name,
  };
  await putJson(wagePath(company.id, month, email), rec);
  return rec;
}

/** Freigabe oder Auszahlung eines Monats, falls es sie gibt. */
export const getWage = (companyId: string, month: string, email: string) => getJson<WageRecord>(wagePath(companyId, month, email));

export async function markPaid(
  company: Company,
  actor: StoredUser,
  month: string,
  email: string,
  input: { method: PayMethod; reference?: string; paidOn?: string },
): Promise<WageRecord> {
  const cur = await getJson<WageRecord>(wagePath(company.id, month, email));
  if (!cur) throw new Error("Erst freigeben, dann auszahlen.");
  if (cur.paidAt) throw new Error("Schon als ausgezahlt vermerkt.");
  const day = input.paidOn && /^\d{4}-\d{2}-\d{2}$/.test(input.paidOn) ? `${input.paidOn}T12:00:00.000Z` : new Date().toISOString();
  const next: WageRecord = {
    ...cur,
    paidAt: day,
    paidBy: actor.email.toLowerCase(),
    paidByName: actor.name,
    method: input.method,
    reference: input.reference?.trim().slice(0, 140) || undefined,
  };
  await putJson(wagePath(company.id, month, email), next);
  return next;
}

/** Freigabe zurücknehmen (nur solange nicht ausgezahlt). */
export async function revokeWage(company: Company, month: string, email: string): Promise<void> {
  const cur = await getJson<WageRecord>(wagePath(company.id, month, email));
  if (!cur) return;
  if (cur.paidAt) throw new Error("Eine vermerkte Auszahlung bleibt stehen.");
  const { deleteJson } = await import("./store");
  await deleteJson(wagePath(company.id, month, email));
}

/** Die letzten n Monate als YYYY-MM, neuester zuerst (Berlin). */
export function lastMonths(n: number, now = new Date()): string[] {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit" }).formatToParts(now);
  let y = Number(parts.find((p) => p.type === "year")?.value);
  let m = Number(parts.find((p) => p.type === "month")?.value);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return out;
}
