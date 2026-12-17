/**
 * Vertragsänderungen (Stefan, 16.12.2026: „beim Lohn festgelegt, dass das
 * einfache Ändern nur durch Vertragsänderung möglich ist").
 *
 * Gesetz: Lohn, Anstellungsart und Wochenstunden eines Menschen ändern sich
 * nur, wenn die Leitung eine Änderung vorschlägt UND die Person selbst mit
 * ihrem Namen zustimmt. Bis dahin gilt der alte Vertrag weiter. Die Änderung
 * gilt ab einem Tag; Arbeit von davor behält ihren Satz (lib/wage-terms.ts).
 * Weniger Lohn gibt es nie rückwirkend. Vorschlag, Zustimmung, Ablehnung und
 * Rücknahme stehen mit Prüfsumme in der Protokollkette.
 *
 * Ehrliche Grenze: Das ist ein dokumentierter Änderungsvertrag in Textform,
 * keine Rechtsberatung. Tarif, Mitbestimmung und Befristungen prüft Stundello nicht.
 */
import { randomUUID } from "crypto";
import { findUser, saveUser } from "./auth";
import { viewAs } from "./employers";
import { recordDigest } from "./protocol";
import { getJson, listJson, updateJson, putJson } from "./store";
import type { Company, StoredUser } from "./types";
import { berlinDay, minimumWage, OWN_CASE_TEXT, ownCase, rateOn, withRate } from "./wage-terms";
import { employmentActive, employmentTerms, getEmployment, getWage, putEmployment, type Employment } from "./wages";

export type Terms = { hourlyRate: number; kind: string; hoursPerWeek?: number };
export type AmendmentStatus = "offen" | "angenommen" | "abgelehnt" | "zurueckgezogen";
export type Amendment = {
  id: string;
  companyId: string;
  email: string;
  name: string;
  before: Terms;
  after: Terms;
  /** Gilt ab diesem Tag (YYYY-MM-DD). */
  from: string;
  reason: string;
  status: AmendmentStatus;
  byEmail: string;
  byName: string;
  at: string;
  signedName?: string;
  decidedAt?: string;
  comment?: string;
  termsDigest: string;
  /** Gesetzlicher Mindestlohn am Starttag, wenn der neue Satz darunter liegt. */
  belowMinimum?: number;
};

const enc = (v: string) => encodeURIComponent(v.toLowerCase());
const dir = (cid: string, email?: string) => `tmax/amendments/${cid}/${email ? `${enc(email)}/` : ""}`;
const path = (a: Pick<Amendment, "companyId" | "email" | "id">) => `${dir(a.companyId, a.email)}${a.id}.json`;

export async function listAmendments(cid: string, email?: string): Promise<Amendment[]> {
  return (await listJson<Amendment>(dir(cid, email))).sort((a, b) => b.at.localeCompare(a.at));
}
export const getAmendment = async (cid: string, id: string, email?: string) => (await listAmendments(cid, email)).find((a) => a.id === id) || null;

const digestOf = (a: Pick<Amendment, "companyId" | "email" | "before" | "after" | "from" | "reason">) =>
  recordDigest({ companyId: a.companyId, email: a.email, before: a.before, after: a.after, from: a.from, reason: a.reason });

async function memberOf(company: Company, email: string): Promise<StoredUser | null> {
  const acc = await findUser(email);
  return acc && viewAs(acc, company.id);
}

/** Was heute gilt: der Vertrag, sonst die Lohn-Stammdaten von früher. */
async function currentTerms(company: Company, person: StoredUser): Promise<{ terms: Terms | null; employment: Employment | null }> {
  const e = await getEmployment(company.id, person.email);
  const rate = rateOn(person.payroll) ?? (employmentActive(e) ? e!.hourlyRate : undefined);
  if (!rate) return { terms: null, employment: e };
  const active = employmentActive(e) ? e! : null;
  return { terms: { hourlyRate: rate, kind: active?.kind || person.payroll?.employmentKind || "Aushilfe", hoursPerWeek: active?.hoursPerWeek }, employment: e };
}

export async function proposeAmendment(
  company: Company,
  actor: StoredUser,
  input: { email: string; hourlyRate: number; kind?: string; hoursPerWeek?: number; from: string; reason: string },
): Promise<Amendment> {
  const email = input.email.toLowerCase();
  if (email === company.ownerEmail.toLowerCase()) throw new Error("Für die Inhaberin gibt es keinen Arbeitsvertrag.");
  if (ownCase(company, actor.email, email)) throw new Error(OWN_CASE_TEXT);
  const person = await memberOf(company, email);
  if (!person || person.memberRole === "client") throw new Error("Diese Person gehört nicht zur Firma.");
  const { terms: before, employment } = await currentTerms(company, person);
  if (!before) throw new Error("Es gibt noch keinen Lohn, der sich ändern könnte. Leg zuerst den Vertrag an.");
  const rate = Math.round(input.hourlyRate * 100) / 100;
  if (!Number.isFinite(rate) || rate <= 0 || rate > 500) throw new Error("Bitte einen Stundenlohn zwischen 0 und 500 € angeben.");
  const after: Terms = { hourlyRate: rate, kind: (input.kind || before.kind).trim().slice(0, 60), hoursPerWeek: input.hoursPerWeek ?? before.hoursPerWeek };
  if (after.kind.toLowerCase() === before.kind.toLowerCase()) after.kind = before.kind;
  if (after.hourlyRate === before.hourlyRate && after.kind === before.kind && after.hoursPerWeek === before.hoursPerWeek) throw new Error("Es hat sich nichts geändert.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.from) || Number.isNaN(Date.parse(input.from))) throw new Error("Bitte angeben, ab wann die Änderung gilt.");
  const reason = input.reason.trim().slice(0, 300);
  if (reason.length < 3) throw new Error("Bitte kurz sagen, warum sich etwas ändert.");
  const today = berlinDay();
  // Weniger Lohn nie für Arbeit, die schon geleistet ist.
  if (after.hourlyRate < before.hourlyRate && input.from <= today) throw new Error("Weniger Lohn gibt es nicht rückwirkend. Wähle einen Tag ab morgen.");
  if (input.from < `${today.slice(0, 7)}-01`) throw new Error("Rückwirkend geht höchstens bis zum Ersten dieses Monats.");
  if (input.from > `${Number(today.slice(0, 4)) + 2}-12-31`) throw new Error("Dieser Tag liegt zu weit in der Zukunft.");
  if (await getWage(company.id, input.from.slice(0, 7), email)) throw new Error("Der Lohn dieses Monats ist schon freigegeben. Wähle einen späteren Monat oder nimm die Freigabe zurück.");
  if ((await listAmendments(company.id, email)).some((a) => a.status === "offen")) throw new Error("Es wartet schon eine Änderung auf Antwort. Zieh sie zuerst zurück.");
  if (employment?.next) throw new Error("Eine vereinbarte Änderung gilt erst noch. Danach kannst du die nächste vorschlagen.");
  const min = minimumWage(company, input.from);
  const core = { companyId: company.id, email, before, after, from: input.from, reason };
  const a: Amendment = {
    id: randomUUID(),
    ...core,
    name: person.name,
    status: "offen",
    byEmail: actor.email.toLowerCase(),
    byName: actor.name,
    at: new Date().toISOString(),
    termsDigest: digestOf(core),
    ...(min && rate < min ? { belowMinimum: min } : {}),
  };
  await putJson(path(a), a);
  return a;
}

/** Genau eine Entscheidung gewinnt, auch bei zwei Geräten gleichzeitig. */
async function decide(a: Amendment, patch: Partial<Amendment>): Promise<Amendment> {
  const stamp = new Date().toISOString();
  const token = randomUUID();
  const next = await updateJson<Amendment & { token?: string }>(path(a), (cur) => (!cur || cur.status !== "offen" ? undefined : { ...cur, ...patch, decidedAt: stamp, token }));
  if (!next || next.token !== token) throw new Error("Darüber ist schon entschieden.");
  return next;
}

export async function acceptAmendment(company: Company, me: StoredUser, id: string, typedName: string): Promise<Amendment> {
  const a = await getAmendment(company.id, id, me.email);
  if (!a) throw new Error("Diese Änderung gibt es nicht mehr.");
  if (a.status !== "offen") throw new Error("Darüber ist schon entschieden.");
  const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  if (clean(typedName).length < 3 || clean(typedName) !== clean(me.name)) throw new Error(`Bitte genau so schreiben, wie dein Name im Konto steht: ${me.name}.`);
  if (digestOf(a) !== a.termsDigest) throw new Error("Die Änderung passt nicht mehr zu ihrer Prüfsumme. Bitte lass sie neu schicken.");
  const person = await memberOf(company, me.email);
  if (!person) throw new Error("Du gehörst nicht zu dieser Firma.");
  const { terms, employment } = await currentTerms(company, person);
  if (!terms || terms.hourlyRate !== a.before.hourlyRate) throw new Error("Der bisherige Lohn ist ein anderer als im Vorschlag. Bitte lass ihn neu schicken.");
  // Blieb der Vorschlag liegen, darf eine Kürzung nicht rückwirkend werden.
  const today = berlinDay();
  if (a.after.hourlyRate < a.before.hourlyRate && a.from < today) throw new Error("Der Tag ist schon vorbei. Weniger Lohn gibt es nicht rückwirkend, bitte lass die Änderung neu schicken.");
  if (await getWage(company.id, a.from.slice(0, 7), me.email)) throw new Error("Der Lohn dieses Monats ist schon freigegeben. Bitte lass die Änderung ab einem späteren Monat schicken.");
  const done = await decide(a, { status: "angenommen", signedName: typedName.trim().replace(/\s+/g, " ") });

  const base: Employment = employmentActive(employment)
    ? employment!
    : { email: a.email, companyId: company.id, ...a.before, status: "unterschrieben", byEmail: a.byEmail, byName: a.byName, at: a.at, termsDigest: "" };
  const signed = { status: "unterschrieben" as const, signedName: done.signedName, signedAt: done.decidedAt };
  const merged: Employment = a.from <= today ? { ...base, ...signed, ...a.after, changedFrom: a.from } : { ...base, next: { from: a.from, ...a.after } };
  await putEmployment({ ...merged, termsDigest: recordDigest(employmentTerms(merged)) });
  // Stand der alte Satz nur im Vertrag, kommt er mit: sonst bekäme frühere Arbeit den neuen.
  const known = rateOn(person.payroll) ? person.payroll : { ...(person.payroll || {}), hourlyRate: a.before.hourlyRate };
  await saveUser({ ...person, payroll: { ...withRate(known, a.from, a.after.hourlyRate), employmentKind: a.from <= today ? a.after.kind : person.payroll?.employmentKind || a.before.kind } });
  return done;
}

export async function declineAmendment(company: Company, me: StoredUser, id: string, comment?: string): Promise<Amendment> {
  const a = await getAmendment(company.id, id, me.email);
  if (!a) throw new Error("Diese Änderung gibt es nicht mehr.");
  return decide(a, { status: "abgelehnt", comment: comment?.trim().slice(0, 300) || undefined });
}

export async function withdrawAmendment(company: Company, id: string): Promise<Amendment> {
  const a = (await getAmendment(company.id, id)) as Amendment | null;
  if (!a) throw new Error("Diese Änderung gibt es nicht mehr.");
  return decide(a, { status: "zurueckgezogen" });
}
