import { randomUUID } from "crypto";
import { companyMembers } from "./company";
import { recordAudit } from "./audit";
import { taxIdOk } from "./market-pass";
import { txt } from "./market";
import { notifyUser } from "./notify";
import { berlinDateStr } from "./planist";
import { recordDigest, recordProtocol, shortChecksum } from "./protocol";
import { DEFAULT_REGION, type Country } from "./region";
import { open, seal } from "./secretbox";
import { deleteJson, getJson, listJson, updateJson } from "./store";
import { daysTo, EMPTY_FORM, HEALTH_KINDS, ibanOk, ID_NOTE, ID_NOTE_VERSION, OTHER_JOBS, POLICY_KINDS, socialOk, staffMissing, tight, type HealthKind, type OtherJob, type Policy, type PolicyKind, type StaffData, type StaffForm } from "./staff-data";
import type { Company, StoredUser } from "./types";
import { getEmployment } from "./wages";

/**
 * Lohndaten einer Person und Versicherungen der Firma (27.12.2026). Alles liegt verschlüsselt (secretbox „personal").
 * Sehen dürfen es nur die Person selbst und die Leitung ihrer Firma. Jedes Öffnen durch die Leitung und jede Ausgabe steht im
 * Protokoll, nie mit den Werten. Nichts davon geht an ein Sprachmodell oder über einen Konnektor. Die App meldet nichts an
 * Behörden: die Sofortmeldung macht die Firma oder ihr Lohnbüro, hier steht nur, dass sie raus ist.
 */
export class StaffError extends Error { constructor(message: string, public status = 400) { super(message); } }
type File = { email: string; name: string; form: StaffForm; at: string; by: string; idNote?: { v: number; text: string; at: string }; sofort?: { at: string; by: string } };
type Firm = { betriebsnummer: string; policies: Policy[] };
type Stored = { v: number; sealed: string };

const USE = "personal";
const low = (s: string) => s.trim().toLowerCase();
const prefix = (companyId: string) => `tmax/staff/${companyId}/`;
const path = (companyId: string, email: string) => `${prefix(companyId)}${encodeURIComponent(low(email))}.json`;
const firmPath = (companyId: string) => `tmax/staff-firm/${companyId}.json`;
export const countryOf = (c: Company): Country => (c.region || DEFAULT_REGION).country;

export const getFile = async (companyId: string, email: string) => open<File>(USE, (await getJson<Stored>(path(companyId, email)))?.sealed);
const listFiles = async (companyId: string) => (await listJson<Stored>(prefix(companyId))).map((s) => open<File>(USE, s?.sealed)).filter((f): f is File => Boolean(f));
export const getFirm = async (companyId: string): Promise<Firm> => open<Firm>(USE, (await getJson<Stored>(firmPath(companyId)))?.sealed) || { betriebsnummer: "", policies: [] };

/** Lesen, ändern und verschlüsselt ablegen in einem Schritt, damit zwei gleichzeitige Änderungen sich nichts wegnehmen. */
async function change<T>(at: string, fn: (was: T | null) => T): Promise<T> {
  let out!: T;
  await updateJson<Stored>(at, (cur) => {
    const was = open<T>(USE, cur?.sealed);
    if (cur?.sealed && !was) throw new StaffError("Die Angaben lassen sich gerade nicht lesen. Bitte versuch es später noch einmal.", 500);
    out = fn(was);
    return { v: 1, sealed: seal(USE, out) };
  });
  return out;
}

/** Wer angestellt ist: Team und eingeladene Leitungen, nicht Inhaber und Kunden. */
const staffOf = async (company: Company) => (await companyMembers(company.id)).filter((m) => m.memberRole !== "client" && low(m.email) !== low(company.ownerEmail));

const isStale = (f: File) => f.idNote?.v !== ID_NOTE_VERSION;
const formOf = (f: File | null): StaffForm => (f ? { ...EMPTY_FORM, ...f.form, idNote: !isStale(f) } : EMPTY_FORM);

export async function staffFor(company: Company, me: StoredUser, lead: boolean, demo: boolean): Promise<StaffData> {
  const country = countryOf(company), base = { country, demo, companyName: company.name };
  const owner = low(me.email) === low(company.ownerEmail);
  let mine: StaffData["me"] = null;
  if (!owner) {
    const f = await getFile(company.id, me.email), form = formOf(f), end = (s: string) => (s ? `•••• ${s.slice(-3)}` : undefined);
    mine = { form: { ...form, social: "", taxId: "", iban: "" }, missing: staffMissing(form, country), at: f?.at, ends: { social: end(form.social), taxId: end(form.taxId), iban: end(form.iban) }, ...(f?.idNote && !isStale(f) ? { idNoteAt: f.idNote.at } : {}) };
  }
  if (!lead) return { ...base, role: "member", me: mine };
  const [team, files, firm] = await Promise.all([staffOf(company), listFiles(company.id), getFirm(company.id)]);
  const people = await Promise.all(team.map(async (m) => {
    const f = files.find((x) => low(x.email) === low(m.email)) || null, e = await getEmployment(company.id, m.email).catch(() => null);
    return { email: low(m.email), name: m.name, kind: e?.kind, startDate: e?.startDate, missing: staffMissing(formOf(f), country), at: f?.at, sofort: f?.sofort };
  }));
  const here = new Set(team.map((m) => low(m.email)));
  return {
    ...base, role: "lead", me: mine, firm,
    people: people.sort((a, b) => Number(b.missing.length > 0) - Number(a.missing.length > 0) || a.name.localeCompare(b.name)),
    gone: files.filter((f) => !here.has(low(f.email))).map((f) => ({ email: f.email, name: f.name })),
  };
}

const person = async (company: Company, email: string) => {
  const p = (await staffOf(company)).find((m) => low(m.email) === low(email));
  if (!p) throw new StaffError("Diese Person gehört nicht zu deinem Team.", 404);
  return p;
};

/** Leitung öffnet die Angaben einer Person: mit vollen Nummern, deshalb steht es im Protokoll. */
export async function staffPerson(company: Company, me: StoredUser, email: string) {
  const p = await person(company, email), f = await getFile(company.id, p.email);
  if (f) await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: p.email, companyId: company.id, action: "staff.view", summary: `Lohndaten von ${p.name} geöffnet.` });
  const form = formOf(f), e = await getEmployment(company.id, p.email).catch(() => null);
  return { email: low(p.email), name: p.name, form, missing: staffMissing(form, countryOf(company)), at: f?.at, by: f?.by, sofort: f?.sofort, idNoteAt: f?.idNote && !isStale(f) ? f.idNote.at : undefined, startDate: e?.startDate, kind: e?.kind };
}

/** Speichern geht auch Stück für Stück: leer heißt „noch offen", falsch wird gleich gesagt. Leere Nummern lassen die gespeicherte stehen. */
export async function saveStaff(company: Company, me: StoredUser, raw: Record<string, unknown>, forEmail?: string): Promise<File> {
  const country = countryOf(company), self = !forEmail || low(forEmail) === low(me.email);
  if (self && low(me.email) === low(company.ownerEmail)) throw new StaffError("Als Inhaber brauchst du hier keine Lohndaten.");
  const who = self ? me : await person(company, forEmail!);
  const today = berlinDateStr(new Date()), birth = txt(raw.birth, 10);
  if (birth && (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || Number.isNaN(Date.parse(birth)) || birth > today || Number(birth.slice(0, 4)) < Number(today.slice(0, 4)) - 100)) throw new StaffError("Bitte prüfe das Geburtsdatum.");
  const social = tight(txt(raw.social, 20)), taxId = tight(txt(raw.taxId, 20)), iban = tight(txt(raw.iban, 44));
  if (social && !socialOk(social, country)) throw new StaffError(country === "DE" ? "Bitte prüfe die Sozialversicherungsnummer. Sie hat 12 Stellen, zum Beispiel 15 070649 C 103." : country === "AT" ? "Bitte prüfe die Versicherungsnummer. Sie hat 10 Ziffern und steht auf der e-card." : "Bitte prüfe die AHV-Nummer. Sie beginnt mit 756.");
  if (taxId && !taxIdOk(taxId)) throw new StaffError("Bitte prüfe die Steuer-ID. Sie hat 11 Ziffern.");
  if (iban && !ibanOk(iban)) throw new StaffError("Bitte prüfe die IBAN. Da stimmt eine Stelle nicht.");
  const at = new Date().toISOString(), pick = <T extends string>(v: unknown, all: readonly T[], or: T | "") => (all.includes(v as T) ? (v as T) : or);
  const file = await change<File>(path(company.id, who.email), (was) => {
    const old = was?.form || EMPTY_FORM, none = raw.socialNone === true && !social && country === "DE";
    // Den Hinweis zum Ausweis bestätigt nur die Person selbst, einmal je Fassung.
    const note = was && !isStale(was) ? was.idNote : self && raw.idNote === true && country === "DE" ? { v: ID_NOTE_VERSION, text: ID_NOTE, at } : undefined;
    return {
      email: low(who.email), name: who.name, at, by: me.name, ...(note ? { idNote: note } : {}), ...(was?.sofort ? { sofort: was.sofort } : {}),
      form: {
        birth, street: txt(raw.street, 120), zip: txt(raw.zip, 10), city: txt(raw.city, 60),
        healthKind: pick<HealthKind>(raw.healthKind, HEALTH_KINDS, "gesetzlich") as HealthKind, healthName: txt(raw.healthName, 80),
        social: none ? "" : social || old.social, socialNone: none, birthName: txt(raw.birthName, 80), birthPlace: txt(raw.birthPlace, 80), birthCountry: txt(raw.birthCountry, 60),
        other: pick<OtherJob>(raw.other, OTHER_JOBS, ""), taxId: taxId || old.taxId, iban: iban || old.iban, idNote: false,
      },
    };
  });
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: who.email, companyId: company.id, action: "staff.save", summary: self ? `${me.name} hat die eigenen Lohndaten gespeichert.` : `Lohndaten von ${who.name} eingetragen.` });
  if (!self) await notifyUser({ userEmail: who.email, companyId: company.id, kind: "staff.data", title: "Deine Lohndaten wurden geändert", body: `${me.name} hat Angaben für dich eingetragen. Schau bitte, ob alles stimmt.` }).catch(() => undefined);
  return file;
}

/** Vermerk, dass die Sofortmeldung raus ist. Die Meldung selbst macht die App nicht. */
export async function markSofort(company: Company, me: StoredUser, email: string, on: boolean) {
  const p = await person(company, email), at = new Date().toISOString();
  await change<File>(path(company.id, p.email), (was) => {
    const { sofort: _was, ...rest } = was || { email: low(p.email), name: p.name, form: EMPTY_FORM, at: "", by: "" };
    return on ? { ...rest, sofort: { at, by: me.name } } : rest;
  });
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: p.email, companyId: company.id, action: "staff.sofort", summary: on ? `Sofortmeldung für ${p.name} als erledigt vermerkt.` : `Vermerk zur Sofortmeldung für ${p.name} zurückgenommen.` });
}

export async function remindStaff(company: Company, me: StoredUser, email?: string): Promise<number> {
  const team = email ? [await person(company, email)] : await staffOf(company), country = countryOf(company);
  let sent = 0;
  for (const p of team) {
    if (low(p.email) === low(me.email) || !staffMissing(formOf(await getFile(company.id, p.email)), country).length) continue;
    await notifyUser({ userEmail: p.email, companyId: company.id, kind: "staff.data", title: "Bitte ergänze deine Lohndaten", body: "Für deinen Lohn fehlen noch Angaben. Das dauert zwei Minuten." });
    sent += 1;
  }
  return sent;
}

/** Ausgeschieden: Wenn nichts mehr abzurechnen ist, löscht die Leitung die Angaben. Wer noch im Team ist, bleibt. */
export async function dropStaff(company: Company, me: StoredUser, email: string) {
  if ((await staffOf(company)).some((m) => low(m.email) === low(email))) throw new StaffError("Diese Person ist noch im Team.");
  const f = await getFile(company.id, email);
  await deleteJson(path(company.id, email));
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: low(email), companyId: company.id, action: "staff.delete", summary: `Lohndaten von ${f?.name || "einer ausgeschiedenen Person"} gelöscht.` });
}

export async function saveNumber(company: Company, me: StoredUser, raw: unknown) {
  const n = tight(txt(raw, 20));
  if (n && !/^\d{8}$/.test(n)) throw new StaffError("Die Betriebsnummer hat 8 Ziffern.");
  await change<Firm>(firmPath(company.id), (was) => ({ policies: was?.policies || [], betriebsnummer: n }));
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, companyId: company.id, action: "staff.firm", summary: n ? "Betriebsnummer gespeichert." : "Betriebsnummer entfernt." });
}

export async function savePolicy(company: Company, me: StoredUser, raw: Record<string, unknown>) {
  const kind = POLICY_KINDS.includes(raw.kind as PolicyKind) ? (raw.kind as PolicyKind) : "andere";
  const name = txt(raw.name, 80), number = txt(raw.number, 40), until = txt(raw.until, 10), phone = txt(raw.phone, 30), id = txt(raw.id, 40);
  if (name.length < 2) throw new StaffError("Bei wem bist du versichert?");
  if (until && (!/^\d{4}-\d{2}-\d{2}$/.test(until) || Number.isNaN(Date.parse(until)))) throw new StaffError("Bitte prüfe das Datum.");
  await change<Firm>(firmPath(company.id), (was) => {
    const list = was?.policies || [], old = list.find((p) => p.id === id);
    if (!old && list.length >= 30) throw new StaffError("Mehr als 30 Versicherungen gehen nicht.");
    const next: Policy = { id: old?.id || randomUUID(), kind, name, ...(number ? { number } : {}), ...(until ? { until } : {}), ...(phone ? { phone } : {}), at: new Date().toISOString(), by: me.name, ...(old?.warned && old.until === until ? { warned: old.warned } : {}) };
    return { betriebsnummer: was?.betriebsnummer || "", policies: old ? list.map((p) => (p.id === old.id ? next : p)) : [...list, next] };
  });
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, companyId: company.id, action: "staff.firm", summary: `Versicherung „${name}" gespeichert.` });
}
export async function dropPolicy(company: Company, me: StoredUser, id: string) {
  let name = "";
  await change<Firm>(firmPath(company.id), (was) => { name = was?.policies.find((p) => p.id === id)?.name || ""; return { betriebsnummer: was?.betriebsnummer || "", policies: (was?.policies || []).filter((p) => p.id !== id) }; });
  if (name) await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, companyId: company.id, action: "staff.firm", summary: `Versicherung „${name}" entfernt.` });
}

/** Hintergrundlauf: 30 Tage vor dem Ende einmal an die Leitung. */
export async function policyDue(company: Company): Promise<number> {
  const firm = await getFirm(company.id), today = berlinDateStr(new Date());
  const due = firm.policies.filter((p) => p.until && p.warned !== p.until && daysTo(p.until, today) <= 30);
  if (!due.length) return 0;
  await change<Firm>(firmPath(company.id), (was) => ({ betriebsnummer: was?.betriebsnummer || "", policies: (was?.policies || []).map((p) => (due.some((d) => d.id === p.id && d.until === p.until) ? { ...p, warned: p.until } : p)) }));
  const leads = new Set([low(company.ownerEmail), ...(await companyMembers(company.id)).filter((m) => m.memberRole === "admin").map((m) => low(m.email))]);
  for (const p of due) {
    const n = daysTo(p.until!, today), day = `${p.until!.slice(8)}.${p.until!.slice(5, 7)}.${p.until!.slice(0, 4)}`;
    for (const to of leads) await notifyUser({ userEmail: to, companyId: company.id, kind: "insurance.due", title: n < 0 ? "Eine Versicherung ist abgelaufen" : "Eine Versicherung läuft ab", body: `${p.name}, gültig bis ${day}.` }).catch(() => undefined);
  }
  return due.length;
}

const cell = (v: string) => { const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const HEALTH: Record<HealthKind, string> = { gesetzlich: "gesetzlich", familie: "familienversichert", privat: "privat" };
const OTHER: Record<string, string> = { nein: "nein", minijob: "Minijob", haupt: "Hauptjob" };

/** Alle Angaben als Tabelle fürs Lohnbüro (Semikolon, für Excel mit BOM). */
export async function staffCsv(company: Company, me: StoredUser): Promise<string> {
  const [team, firm] = await Promise.all([staffOf(company), getFirm(company.id)]), country = countryOf(company), de = country === "DE";
  const head = ["Name", "Geburtsdatum", "Straße", "PLZ", "Ort", country === "CH" ? "AHV-Nummer" : "Sozialversicherungsnummer", ...(de ? ["Geburtsname", "Geburtsort", "Geburtsland", "Krankenversicherung", "Krankenkasse", "Weitere Beschäftigung", "Steuer-ID"] : []), "IBAN", "Anstellung", "Stunden je Woche", "Beginn", ...(de ? ["Sofortmeldung vermerkt am", "Hinweis zum Ausweis bestätigt am", "Betriebsnummer"] : []), "Es fehlt noch"];
  const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" }) : "");
  const LABEL: Record<string, string> = { birth: "Geburtsdatum", address: "Anschrift", healthName: "Krankenkasse", social: "Versicherungsnummer", origin: "Geburtsort und -land", other: "Weitere Beschäftigung", taxId: "Steuer-ID", iban: "IBAN", idNote: "Hinweis zum Ausweis" };
  const rows = await Promise.all(team.map(async (m) => {
    const f = await getFile(company.id, m.email), x = formOf(f), e = await getEmployment(company.id, m.email).catch(() => null);
    return [m.name, x.birth ? day(`${x.birth}T12:00:00Z`) : "", x.street, x.zip, x.city, x.social, ...(de ? [x.birthName, x.birthPlace, x.birthCountry, x.healthName ? HEALTH[x.healthKind] : "", x.healthName, OTHER[x.other] || "", x.taxId] : []), x.iban, e?.kind || "", e?.hoursPerWeek ? String(e.hoursPerWeek).replace(".", ",") : "", e?.startDate ? day(`${e.startDate}T12:00:00Z`) : "", ...(de ? [day(f?.sofort?.at), day(f?.idNote?.at), firm.betriebsnummer] : []), staffMissing(x, country).map((k) => LABEL[k]).join(", ")];
  }));
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, companyId: company.id, action: "staff.export", summary: `Lohndaten von ${team.length} Personen als Tabelle geladen.` });
  // Prüf-ID wie bei jedem anderen Export (31.12.2026). In der Kette stehen nur die Zahl der Personen und ein Abdruck, nie ein Wert daraus.
  const entry = await recordProtocol(company.id, { kind: "export.staff", actorEmail: me.email, actorName: me.name, summary: `Lohndaten von ${team.length} ${team.length === 1 ? "Person" : "Personen"} als Tabelle geladen`, refType: "export", refId: "personal", digest: recordDigest(rows) }).catch(() => null);
  const note = `Prüfvermerk: Diese Tabelle kommt aus Stundello, die Ausgabe steht im Protokoll der Firma.${entry ? ` Prüf-ID: ${shortChecksum(entry.checksum)}` : ""}`;
  return "\ufeff" + [head, ...rows, [], [note]].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

/** Für den Export der eigenen Daten. */
export const ownStaff = async (me: StoredUser) => (me.companyId ? getFile(me.companyId, me.email) : null);
