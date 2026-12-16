/**
 * Alles über geschützten Lohn und geschützte Zeiten an einer Stelle
 * (16.12.2026): was gilt, was wartet, was die Prüfung bemerkt hat und was im
 * Protokoll steht. Lesen nur die Person selbst und ihre Leitung.
 */
import { listAmendments, type Amendment } from "./amendments";
import { companyById, companyMembers } from "./company";
import { berlinDateStr } from "./planist";
import { listProtocol, logShiftEvent, shortChecksum, verifyProtocol, type ProtocolEntry } from "./protocol";
import { checkSentence, checkShift, type ShiftCheck } from "./shift-check";
import type { Company, Shift, StoredUser } from "./types";
import { berlinDay, rateOn, SINCE_ALWAYS } from "./wage-terms";
import { employmentActive, getEmployment, type Employment } from "./wages";
import { entriesAt, shiftsAt } from "./workdata";

export type CheckedShift = {
  id: string; email: string; name: string; startAt: string; endAt?: string; label?: string;
  check: ShiftCheck; note?: { text: string; at: string }; approval?: "freigegeben" | "zurueck";
};

export async function checkedShifts(company: Company, person: Pick<StoredUser, "email" | "name">, days: number): Promise<CheckedShift[]> {
  const since = berlinDay(new Date(Date.now() - days * 86_400_000));
  const [shifts, plan] = await Promise.all([shiftsAt(company.id, person.email), entriesAt(company.id, person.email)]);
  return shifts
    .filter((s) => s.status === "done" && !s.importBatchId && berlinDateStr(s.startAt) >= since)
    .sort((a, b) => b.startAt.localeCompare(a.startAt))
    .map((s) => ({
      id: s.id, email: person.email.toLowerCase(), name: person.name, startAt: s.startAt, endAt: s.endAt, label: s.label,
      check: checkShift(s, { sites: company.sites, plan, others: shifts }),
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
    await logShiftEvent(user, shift, "shift.check", found.length ? `Automatisch geprüft: ${found.map(checkSentence).join(", ")}` : "Automatisch geprüft: Ort und Zeit passen");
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

const line = (e: ProtocolEntry) => ({ no: e.seq, at: e.at, text: e.summary, by: e.actorName || "Schifta", sum: shortChecksum(e.checksum) });

export async function protectionFor(company: Company, me: StoredUser, lead: boolean) {
  const mine = me.email.toLowerCase();
  const [log, chain, changes] = await Promise.all([listProtocol(company.id, 600), verifyProtocol(company.id), listAmendments(company.id, lead ? undefined : mine)]);
  const base = { role: lead ? "lead" as const : "member" as const, name: me.name, companyName: company.name, chain: { ok: chain.valid, count: chain.count, since: chain.since }, changes: changes as Amendment[] };
  if (!lead) {
    const shifts = await checkedShifts(company, me, 30);
    const ids = new Set(shifts.map((s) => s.id));
    const about = log.filter((e) => e.kind !== "log" && (e.actorEmail === mine || e.refId === mine || (e.refId || "").endsWith(`:${mine}`) || ids.has(e.refId || "")));
    const employment = await getEmployment(company.id, mine);
    return { ...base, terms: await termsView(company, me), offer: employment?.status === "angeboten" ? employment : null, shifts, log: about.slice(0, 12).map(line) };
  }
  const members = (await companyMembers(company.id)).filter((m) => m.memberRole !== "client" && m.email.toLowerCase() !== company.ownerEmail.toLowerCase());
  const people = await Promise.all(members.map(async (m) => ({ email: m.email.toLowerCase(), name: m.name, avatarUrl: m.avatarUrl, terms: await termsView(company, m) })));
  const all = (await Promise.all(members.map((m) => checkedShifts(company, m, 30)))).flat().sort((a, b) => b.startAt.localeCompare(a.startAt));
  const about = log.filter((e) => /^(wage|employment|time|shift\.(check|explain|edit|delete))/.test(e.kind));
  return { ...base, people, checked: all.length, shifts: all.filter((s) => s.check.verdict === "ansehen").slice(0, 40), log: about.slice(0, 12).map(line) };
}

/** Die Person erklärt einen Hinweis. An den Zeiten ändert das nichts. */
export async function explainShift(company: Company, me: StoredUser, id: string, text: string): Promise<void> {
  const clean = text.trim().slice(0, 300);
  if (clean.length < 3) throw new Error("Bitte schreib kurz, was los war.");
  const { updateJson } = await import("./store");
  const owns = (await shiftsAt(company.id, me.email)).some((s) => s.id === id);
  if (!owns) throw new Error("Diese Schicht gibt es bei dir nicht.");
  const next = await updateJson<Shift>(`tmax/shifts/${encodeURIComponent(me.email.toLowerCase())}/${id}.json`, (cur) => (cur ? { ...cur, checkNote: { text: clean, at: new Date().toISOString() } } : undefined));
  if (next) await logShiftEvent(me, next, "shift.explain", `Hinweis erklärt: ${clean}`);
}

