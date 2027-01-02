/**
 * Alles über geschützten Lohn und geschützte Zeiten an einer Stelle
 * (16.12.2026): was gilt, was wartet, was die Prüfung bemerkt hat und was im
 * Protokoll steht. Lesen nur die Person selbst und ihre Leitung.
 */
import { readableSummary } from "./readable";
import { listAmendments, type Amendment } from "./amendments";
import { companyById, companyMembers } from "./company";
import { berlinDateStr } from "./planist";
import { listProtocol, logShiftEvent, shortChecksum, verifyProtocol, type ProtocolEntry } from "./protocol";
import { checkSentence, checkShift } from "./shift-check";
import { reportSource } from "./shift-check-load";
import type { ShiftReport } from "./shift-check-report";
import { listJson, updateJson } from "./store";
import { netMs, type Company, type Shift, type StoredUser } from "./types";
import { berlinDay, rateOn, SINCE_ALWAYS } from "./wage-terms";
import { employmentActive, getEmployment, getWage, lastMonths, type Employment, type WageRecord } from "./wages";
import { listAsks } from "./wage-pay";
import { entriesAt, shiftsAt } from "./workdata";

export type CheckedShift = {
  id: string; email: string; name: string; startAt: string; endAt?: string; label?: string;
  check: ShiftReport; note?: { text: string; at: string }; approval?: "freigegeben" | "zurueck";
};

export async function checkedShifts(company: Company, person: Pick<StoredUser, "email" | "name">, days: number): Promise<CheckedShift[]> {
  const since = berlinDay(new Date(Date.now() - days * 86_400_000));
  const [shifts, plan] = await Promise.all([shiftsAt(company.id, person.email), entriesAt(company.id, person.email)]);
  const report = await reportSource(company);
  return shifts
    .filter((s) => s.status === "done" && !s.importBatchId && berlinDateStr(s.startAt) >= since)
    .sort((a, b) => b.startAt.localeCompare(a.startAt))
    .map((s) => ({
      id: s.id, email: person.email.toLowerCase(), name: person.name, startAt: s.startAt, endAt: s.endAt, label: s.label,
      check: report(s, { plan, others: shifts }),
      ...(s.checkNote ? { note: s.checkNote } : {}),
      ...(s.approval ? { approval: s.approval.status === "freigegeben" ? "freigegeben" as const : "zurueck" as const } : {}),
    }));
}

/** Nach dem Beenden: Bemerkt die Prüfung etwas, steht es in der Kette. Hält das Beenden nie auf. */
export async function logShiftCheck(user: { email: string; name: string }, shift: Shift): Promise<void> {
  try {
    const company = shift.companyId ? await companyById(shift.companyId) : null;
    if (!company) return;
    const [others, plan] = await Promise.all([shiftsAt(company.id, user.email), entriesAt(company.id, user.email)]);
    const found = checkShift(shift, { sites: company.sites, plan, others }).points.filter((p) => p.level === "hinweis");
    // Der Abdruck gehört zum Stand von jetzt: der Abschluss kann inzwischen dazugekommen sein.
    await logShiftEvent(user, others.find((s) => s.id === shift.id) || shift, "shift.check", found.length ? `Automatisch geprüft: ${found.map(checkSentence).join(", ")}` : "Automatisch geprüft: Ort und Zeit passen");
  } catch {
    /* Die Prüfung ist Zusatz. */
  }
}

export type WageTermsView = {
  rate: number | null; kind?: string; hoursPerWeek?: number; state: Employment["status"] | "keiner"; since?: string;
  next?: { from: string; hourlyRate: number }; steps: { from: string | null; rate: number }[];
};

export async function termsView(company: Company, person: StoredUser): Promise<WageTermsView> {
  const e = await getEmployment(company.id, person.email);
  const today = berlinDay();
  const active = employmentActive(e) ? e! : null;
  return {
    rate: rateOn(person.payroll) ?? active?.hourlyRate ?? null,
    kind: active?.kind ?? person.payroll?.employmentKind,
    hoursPerWeek: active?.hoursPerWeek,
    state: e?.status ?? "keiner",
    since: active?.changedFrom ?? active?.startDate,
    ...(active?.next && active.next.from > today ? { next: { from: active.next.from, hourlyRate: active.next.hourlyRate } } : {}),
    steps: (person.payroll?.rates || []).map((s) => ({ from: s.from === SINCE_ALWAYS ? null : s.from, rate: s.rate })).reverse(),
  };
}

const line = (e: ProtocolEntry) => ({ no: e.seq, at: e.at, text: readableSummary(e.summary), by: e.actorName || "Stundello", sum: shortChecksum(e.checksum) });

/**
 * `selfView`: die Leitung sieht sich die Seite als Kraft an (lib/self-view.ts). Dann zählen im Protokoll nur Einträge ÜBER sie,
 * nicht die, die sie als Leitung über andere geschrieben hat (dort stehen Namen und Löhne des Teams; gefunden am 02.01.2027).
 */
export async function protectionFor(company: Company, me: StoredUser, lead: boolean, selfView = false) {
  const mine = me.email.toLowerCase();
  const [log, chain, changes] = await Promise.all([listProtocol(company.id, 600), verifyProtocol(company.id), listAmendments(company.id, lead ? undefined : mine)]);
  const base = { role: lead ? "lead" as const : "member" as const, name: me.name, companyName: company.name, chain: { ok: chain.valid, count: chain.count, since: chain.since }, changes: changes as Amendment[] };
  if (!lead) {
    const shifts = await checkedShifts(company, me, 30);
    const ids = new Set(shifts.map((s) => s.id));
    const about = log.filter((e) => e.kind !== "log" && ((!selfView && e.actorEmail === mine) || e.refId === mine || (e.refId || "").endsWith(`:${mine}`) || ids.has(e.refId || "")));
    const employment = await getEmployment(company.id, mine);
    return { ...base, fixes: await fixesOf(company, me), receipts: await receiptsOf(company, mine), terms: await termsView(company, me), offer: employment?.status === "angeboten" ? employment : null, shifts, log: about.slice(0, 12).map(line) };
  }
  const members = (await companyMembers(company.id)).filter((m) => m.memberRole !== "client" && m.email.toLowerCase() !== company.ownerEmail.toLowerCase());
  const people = await Promise.all(members.map(async (m) => ({ email: m.email.toLowerCase(), name: m.name, avatarUrl: m.avatarUrl, terms: await termsView(company, m) })));
  const all = (await Promise.all(members.map((m) => checkedShifts(company, m, 30)))).flat().sort((a, b) => b.startAt.localeCompare(a.startAt));
  // Die Leitung sieht, was strittig ist; Bestätigtes steht im Protokoll.
  const fixes = (await Promise.all(members.map((m) => fixesOf(company, m)))).flat().filter((f) => f.answer && !f.answer.ok);
  const receipts = (await receiptsOf(company)).filter((r) => r.receipt && !r.receipt.ok);
  const about = log.filter((e) => /^(wage|employment|time|shift\.(check|explain|edit|delete))/.test(e.kind));
  // Wer nach seinem Lohn gefragt hat und noch keine Auszahlung vermerkt bekam (lib/wage-pay.ts). Ohne Beträge.
  const asks = (await Promise.all(lastMonths(6).map((m) => listAsks(company.id, m).catch(() => [])))).flat().filter((a) => !a.closedAt).sort((a, b) => b.at.localeCompare(a.at));
  return { ...base, fixes, receipts, asks, people, checked: all.length, shifts: all.filter((s) => s.check.verdict === "ansehen").slice(0, 40), log: about.slice(0, 12).map(line) };
}

/** Was die Leitung nach der Freigabe an einer Zeit geändert hat, mit Vorher und Nachher. */
export type FixView = {
  id: string; email: string; name: string; label?: string; reason?: string; byName: string; at: string;
  before?: { startAt: string; endAt?: string; minutes: number }; after: { startAt: string; endAt?: string; minutes: number };
  answer?: { ok: boolean; text?: string; at: string };
};
const span = (s: Shift) => ({ startAt: s.startAt, endAt: s.endAt, minutes: Math.round(netMs(s) / 60_000) });

async function fixesOf(company: Company, person: Pick<StoredUser, "email" | "name">): Promise<FixView[]> {
  const mine = person.email.toLowerCase();
  const all = await shiftsAt(company.id, mine);
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const replaced = new Set(all.map((s) => s.correctsShiftId));
  return all
    // Was die Person selbst beantragt hat, braucht keine zweite Zustimmung.
    .filter((s) => s.correctsShiftId && s.correctedBy && s.correctedBy.toLowerCase() !== mine && !replaced.has(s.id) && (s.approval?.at || s.createdAt) >= since)
    .map((s) => {
      const was = all.find((o) => o.id === s.correctsShiftId);
      return { id: s.id, email: mine, name: person.name, label: s.label, reason: s.correctionReason, byName: s.approval?.byName || "Leitung", at: s.approval?.at || s.createdAt, ...(was ? { before: span(was) } : {}), after: span(s), ...(s.fixAnswer ? { answer: s.fixAnswer } : {}) };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

export type ReceiptView = { month: string; email: string; name: string; amount: number; paidAt: string; method?: string; reference?: string; receipt?: { ok: boolean; text?: string; at: string } };
async function receiptsOf(company: Company, email?: string): Promise<ReceiptView[]> {
  const lists = await Promise.all(lastMonths(6).map((m) => (email ? getWage(company.id, m, email).then((r) => (r ? [r] : [])) : listJson<WageRecord>(`tmax/wages/${company.id}/${m}/`))));
  return lists.flat().filter((r) => r.paidAt && r.email !== company.ownerEmail.toLowerCase()).map((r) => ({ month: r.month, email: r.email, name: r.name, amount: r.amount, paidAt: r.paidAt!, method: r.method, reference: r.reference, ...(r.receipt ? { receipt: r.receipt } : {}) }));
}

/** Zustimmung oder Widerspruch zu einer Korrektur. Der Widerspruch ändert die Zeit nicht, er steht daneben und im Protokoll. */
export async function answerFix(company: Company, me: StoredUser, id: string, ok: boolean, text?: string): Promise<FixView> {
  const fix = (await fixesOf(company, me)).find((f) => f.id === id);
  if (!fix) throw new Error("Diese Korrektur gibt es nicht mehr.");
  const clean = text?.trim().slice(0, 300) || undefined;
  if (!ok && (clean || "").length < 3) throw new Error("Bitte schreib kurz, was nicht stimmt.");
  const at = new Date().toISOString();
  const next = await updateJson<Shift>(`tmax/shifts/${encodeURIComponent(me.email.toLowerCase())}/${id}.json`, (cur) => (!cur || cur.fixAnswer?.ok ? undefined : { ...cur, fixAnswer: { ok, at, ...(clean ? { text: clean } : {}) } }));
  if (next?.fixAnswer?.at !== at) throw new Error("Das hast du schon beantwortet.");
  await logShiftEvent(me, next, "time.answer", ok ? "Korrektur der Leitung bestätigt" : `Korrektur der Leitung widersprochen: ${clean}`);
  return { ...fix, answer: next.fixAnswer };
}

/** Die Person erklärt einen Hinweis. An den Zeiten ändert das nichts. */
export async function explainShift(company: Company, me: StoredUser, id: string, text: string): Promise<void> {
  const clean = text.trim().slice(0, 300);
  if (clean.length < 3) throw new Error("Bitte schreib kurz, was los war.");
  const owns = (await shiftsAt(company.id, me.email)).some((s) => s.id === id);
  if (!owns) throw new Error("Diese Schicht gibt es bei dir nicht.");
  const next = await updateJson<Shift>(`tmax/shifts/${encodeURIComponent(me.email.toLowerCase())}/${id}.json`, (cur) => (cur ? { ...cur, checkNote: { text: clean, at: new Date().toISOString() } } : undefined));
  if (next) await logShiftEvent(me, next, "shift.explain", `Hinweis erklärt: ${clean}`);
}

