import { ULTRA_NEUKUNDEN_RABATT_PROZENT } from "./tarif";
/**
 * Firmenbereich: Ein Admin legt eine Firma an und lädt seine Leute
 * per Einladungs-Code (teilen) oder E-Mail ein. Wer mit dem Code
 * beitritt, wird der Firma zugeordnet (StoredUser.companyId).
 * Team-Funktionen (Übersicht, Zuweisungen, Aufgaben) sehen nur noch
 * die Mitglieder der eigenen Firma.
 */
import { randomBytes, randomUUID } from "crypto";
import { findUser, saveUser } from "./auth";
import { enterWorkplace, rememberHome, stashActive, switchEmployer, viewAs } from "./employers";
import { sanitizeSource } from "./source";
import { getJson, listJson, putJson, updateJson } from "./store";
import type { AutomationSettings, Company, PayrollSettings, StoredUser } from "./types";

const companyPath = (id: string) => `tmax/companies/${id}.json`;
const companyPrefix = "tmax/companies/";
const userPrefix = "tmax/users/";

/** Lesbarer Code aus 6 Zeichen (ohne verwechselbare Zeichen wie 0/O, 1/I). */
function makeInviteCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(6);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export async function listCompanies(): Promise<Company[]> {
  return listJson<Company>(companyPrefix);
}

/** Die Firma, die dieser Admin besitzt (höchstens eine pro Admin). */
export async function companyOfOwner(ownerEmail: string): Promise<Company | null> {
  const all = await listCompanies();
  return all.find((c) => c.ownerEmail === ownerEmail.toLowerCase()) || null;
}

export async function companyById(id: string): Promise<Company | null> {
  return getJson<Company>(companyPath(id));
}

export async function companyByInviteCode(code: string): Promise<Company | null> {
  const clean = code.trim().toUpperCase();
  if (!clean) return null;
  const all = await listCompanies();
  return all.find((c) => c.inviteCode === clean) || null;
}

export async function createCompany(owner: StoredUser, name: string, extra: Partial<Company> = {}, fresh = false): Promise<Company> {
  // `fresh`: der Aufrufer hat gerade alles gelöscht (Demo-Raum); die Ablage zeigt Gelöschtes noch kurz an, deshalb nicht nachsehen.
  const existing = fresh ? null : await companyOfOwner(owner.email);
  if (existing) return existing;
  let code = makeInviteCode();
  // Kollision praktisch ausgeschlossen, trotzdem eindeutig halten.
  while (await companyByInviteCode(code)) code = makeInviteCode();
  const company: Company = {
    id: randomUUID(),
    name,
    ownerEmail: owner.email.toLowerCase(),
    inviteCode: code,
    createdAt: new Date().toISOString(),
    ...extra,
  };
  await putJson(companyPath(company.id), company);
  return company;
}

/** Firma eines beliebigen Nutzers: eigene (Admin) oder beigetretene (Mitarbeiter). */
export async function companyOfUser(user: StoredUser): Promise<Company | null> {
  // Admin einer fremden Firma, als dieser Arbeitsplatz gewählt (lib/employers).
  if (user.role === "lead" && user.companyId && user.memberRole === "admin") {
    const joined = await companyById(user.companyId);
    if (joined) return joined;
  }
  if (user.role === "lead") {
    const own = await companyOfOwner(user.email);
    if (own) return own;
  }
  if (user.companyId) return companyById(user.companyId);
  return null;
}

/** Konto für den Beitritt vorbereiten: bisherige Firma bleibt als weiterer Arbeitgeber erhalten. */
export async function prepareJoin(user: StoredUser, companyId: string): Promise<StoredUser> {
  const now = await companyOfUser(user);
  if (now?.id === companyId) return { ...user };
  const own = now?.ownerEmail === user.email.toLowerCase();
  // Schon dabei, nur gerade bei einem anderen Arbeitgeber gewählt: dorthin wechseln. Vorher legte ein erneuter
  // Beitritt die Stelle neu an und Lohn, Urlaub und Eintritt dort waren weg (Konten-Prüfung, 22.12.2026).
  const back = switchEmployer(user, now?.id || null, own, companyId);
  if (back) return back;
  return enterWorkplace(stashActive(user, now?.id || null, own), companyId);
}

/** Hat die Leitung dieser Adresse den Zugang beendet? Dann hilft weder der alte Code noch ein offener Link. */
export function wasRemoved(company: Pick<Company, "removedEmails">, email: string): boolean {
  return (company.removedEmails || []).includes(email.trim().toLowerCase());
}

/** Sperre setzen (Entfernen) oder aufheben (neue Einladung an genau diese Adresse wurde angenommen). */
export async function markRemoved(company: Company, email: string, removed: boolean): Promise<void> {
  const mail = email.trim().toLowerCase();
  await updateJson<Company>(companyPath(company.id), (cur) => {
    if (!cur) return undefined;
    const rest = (cur.removedEmails || []).filter((e) => e !== mail);
    return { ...cur, removedEmails: removed ? [...rest, mail] : rest };
  });
}

/** Mitglied einer Firma, auch wenn gerade ein anderer Arbeitgeber gewählt ist. */
export async function findMember(email: string, companyId: string): Promise<StoredUser | null> {
  const u = await findUser(email);
  return u ? viewAs(u, companyId) : null;
}

export type EmployerInfo = { id: string; name: string; logoUrl?: string; role: "owner" | "admin" | "worker" | "client"; active: boolean; contactName?: string; contactEmail?: string };

/** Alle Arbeitgeber einer Person, der gewählte zuerst. */
export async function employersOf(user: StoredUser): Promise<EmployerInfo[]> {
  const now = await companyOfUser(user);
  const mail = user.email.toLowerCase();
  const list: { company: Company; memberRole?: string; active: boolean }[] = now ? [{ company: now, memberRole: user.memberRole, active: true }] : [];
  for (const m of user.memberships || []) {
    const c = await companyById(m.companyId);
    if (c && !list.some((x) => x.company.id === c.id)) list.push({ company: c, memberRole: m.memberRole, active: false });
  }
  return Promise.all(
    list.map(async ({ company, memberRole, active }) => {
      const owner = company.ownerEmail === mail ? user : await findUser(company.ownerEmail);
      return {
        id: company.id,
        name: company.name,
        logoUrl: company.logoUrl,
        role: company.ownerEmail === mail ? ("owner" as const) : memberRole === "admin" || memberRole === "client" ? memberRole : ("worker" as const),
        active,
        contactName: owner?.name,
        contactEmail: company.ownerEmail,
      };
    }),
  );
}

/** Anderen Arbeitgeber wählen; null = dort gehört die Person nicht hin. */
export async function chooseEmployer(user: StoredUser, companyId: string): Promise<StoredUser | null> {
  const now = await companyOfUser(user);
  const next = switchEmployer(user, now?.id || null, now?.ownerEmail === user.email.toLowerCase(), companyId);
  if (!next) return null;
  if (next !== user) await saveUser(next);
  return next;
}

/** Mitglieder einer Firma (ohne den Inhaber selbst). */
export async function companyMembers(companyId: string): Promise<StoredUser[]> {
  const users = await listJson<StoredUser>(userPrefix);
  users.forEach(rememberHome);
  return users
    .map((u) => viewAs(u, companyId))
    .filter((u): u is StoredUser => Boolean(u))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Arbeitstage der Firma speichern (vom Admin gesetzt, 0 = Mo … 6 = So).
 *  Transaktional über updateJson (Bündel 7): parallele Änderungen am
 *  selben Firmen-Datensatz überschreiben sich nicht mehr gegenseitig. */
export async function saveCompanyWorkdays(company: Company, workdays: number[]): Promise<Company> {
  const clean = [...new Set(workdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort(
    (a, b) => a - b,
  );
  const updated = await updateJson<Company>(companyPath(company.id), (current) =>
    current ? { ...current, workdays: clean } : { ...company, workdays: clean },
  );
  return updated || { ...company, workdays: clean };
}

/** Ab dem wievielten Krankheitstag ein Krankenschein verlangt wird (0 = nie). */
export async function saveCompanySickNote(company: Company, fromDay: number): Promise<Company> {
  const n = Number.isInteger(fromDay) && fromDay >= 1 && fromDay <= 14 ? fromDay : 0;
  const updated = await updateJson<Company>(companyPath(company.id), (current) =>
    current ? { ...current, sickNoteFromDay: n } : { ...company, sickNoteFromDay: n },
  );
  return updated || { ...company, sickNoteFromDay: n };
}

/** Tarif der Firma speichern (Free ↔ Team, nur Inhaber). */
export async function saveCompanyTarif(
  company: Company,
  tarif: "free" | "team" | "ultra",
  /** Was im selben Zug mitgeschrieben wird (App-Store-Abo). */
  dazu: Partial<Company> = {},
): Promise<Company> {
  // Nur verlängert, nicht gewechselt: das Datum bleibt.
  const tarifSeit = dazu.appstore && company.tarif === tarif && company.tarifSeit ? company.tarifSeit : new Date().toISOString();
  // Neukunden-Aktion Ultra: beim ersten Wechsel den Rabatt an der Firma sichern.
  const extra = (base: Company): Partial<Company> =>
    tarif === "ultra" && !base.ultraJemals
      ? { ultraJemals: true, ...(ULTRA_NEUKUNDEN_RABATT_PROZENT ? { ultraRabattProzent: ULTRA_NEUKUNDEN_RABATT_PROZENT } : {}) }
      : {};
  const updated = await updateJson<Company>(companyPath(company.id), (current) => {
    const base = current || company;
    // Wer neu bucht, hat nicht mehr gekündigt.
    return { ...base, tarif, tarifSeit, ...extra(base), ...dazu, ...(tarif === "free" ? {} : { cancelledAt: undefined, cancelEffectiveAt: undefined }) };
  });
  return updated || { ...company, tarif, tarifSeit, ...extra(company), ...dazu };
}

/** Ranglisten-Einstellung der Gamification speichern (nur Admin). */
export async function saveCompanyLeaderboard(company: Company, enabled: boolean): Promise<Company> {
  const updated = await updateJson<Company>(companyPath(company.id), (current) =>
    current ? { ...current, leaderboardEnabled: enabled } : { ...company, leaderboardEnabled: enabled },
  );
  return updated || { ...company, leaderboardEnabled: enabled };
}

/** Profil-Felder der Firma speichern (Anlege-Ablauf + Einstellungen, 11.12.2026). */
export async function saveCompanyProfile(
  company: Company,
  patch: { name?: string; industry?: string; teamSize?: string; logoUrl?: string; region?: Company["region"]; locationRequired?: boolean; startRule?: "objekt" | "km"; roomNames?: Record<string, string> },
): Promise<Company> {
  const updated = await updateJson<Company>(companyPath(company.id), (current) =>
    current ? { ...current, ...patch } : { ...company, ...patch },
  );
  return updated || { ...company, ...patch };
}

/** Automationen der Firma speichern (nur Admin-Aktionen rufen das auf). */
export async function saveCompanyAutomations(
  company: Company,
  automations: AutomationSettings,
): Promise<Company> {
  const updated = await updateJson<Company>(companyPath(company.id), (current) =>
    current ? { ...current, automations } : { ...company, automations },
  );
  return updated || { ...company, automations };
}

/** Zuschlags-Regeln der Firma speichern (Bündel 8, nur Admin-Aktionen). */
export async function saveCompanyPayroll(
  company: Company,
  payroll: PayrollSettings,
): Promise<Company> {
  const updated = await updateJson<Company>(companyPath(company.id), (current) =>
    current ? { ...current, payroll } : { ...company, payroll },
  );
  return updated || { ...company, payroll };
}

/**
 * Nutzer per Code einer Firma zuordnen. Gibt die Firma zurück oder null.
 * Die Herkunft des Beitritts (Lead-Messung) füllt — falls mitgegeben —
 * die Konto-Herkunft, solange dort noch keine steht.
 */
export async function joinCompany(user: StoredUser, code: string, rawSource?: unknown): Promise<Company | null> {
  const company = await companyByInviteCode(code);
  if (!company) return null;
  if (company.ownerEmail === user.email.toLowerCase()) return company; // eigene Firma
  // Von der Leitung entfernt: der alte Code öffnet die Tür nicht wieder.
  if (wasRemoved(company, user.email)) return null;
  const stored = (await findUser(user.email)) || user;
  // Schon Mitglied (gewählt oder als weiterer Arbeitgeber)? Dann ändert der Code nichts an der Rolle:
  // vorher stufte er Admins still zur Mitarbeiterin zurück.
  const before = viewAs(stored, company.id);
  const fresh = await prepareJoin(stored, company.id);
  if (!before) {
    // Als Client eingeladen? Dann gilt ab dem Beitritt die Client-Rolle,
    // sonst die Mitarbeiter-Rolle — automatisch, ohne Auswahl.
    fresh.memberRole = (company.clientEmails || []).includes(user.email.toLowerCase()) ? "client" : "worker";
    // Rollen-Modell: Wer einer fremden Firma beitritt und keine eigene
    // besitzt, ist Mitglied — das Konto wird von „lead" (Direkt-
    // Registrierung = Inhaber) auf „solo" zurückgestuft.
    // Wer selbst eine Firma hat, behält sie als zweiten Arbeitsplatz (lib/employers).
    fresh.role = "solo";
  }
  const source = sanitizeSource(rawSource);
  if (source && !fresh.source) fresh.source = source;
  await saveUser(fresh);
  if (!before) await (await import("./join-news")).announceJoin(company, fresh);
  return company;
}

/**
 * Führt dieses Konto diese Firma: als Inhaberin oder als eingeladener Admin am gewählten Arbeitsplatz?
 * Für Routen, die die Firma schon kennen. Vorher fragten einige nur nach der Inhaberin, und eingeladene
 * Admins blieben außen vor (Kontrollen, Hinweise, Automationen; Konten-Prüfung, 22.12.2026).
 */
export function leadsCompany(user: Pick<StoredUser, "email" | "role" | "memberRole" | "companyId">, company: Pick<Company, "id" | "ownerEmail">): boolean {
  if (user.role !== "lead") return false;
  return company.ownerEmail === user.email.toLowerCase() || (user.memberRole === "admin" && user.companyId === company.id);
}

/**
 * Firma, die dieser Nutzer verwalten darf (Sicherheits-Prüfung,
 * 13.12.2026): Admins sind Nutzer mit Rolle „lead" — als Inhaber ODER
 * als beigetretener Admin. Früher fragten viele Admin-Routen nur
 * „besitzt er eine Firma?" und lieferten beigetretenen Admins 400/leer.
 * Inhaber-Aktionen (Kündigung, Tarif, Konto löschen) bleiben bei
 * companyOfOwner.
 */
export async function adminCompanyOf(user: StoredUser): Promise<Company | null> {
  if (user.role !== "lead") return null;
  const company = await companyOfUser(user);
  // „lead" gilt nur für die eigene Firma oder als eingeladener Admin, nie als
  // Mitarbeiter eines weiteren Arbeitgebers.
  if (company && company.ownerEmail !== user.email.toLowerCase() && user.memberRole !== "admin") return null;
  return company;
}

/**
 * Firma ändern, ohne gleichzeitige Änderungen anderer zu überschreiben
 * (Sicherheits-Prüfung, 13.12.2026): Übernommen werden nur die Felder,
 * die sich gegenüber dem gelesenen Stand `before` wirklich geändert
 * haben — atomar auf den frischen Datensatz. Vorher schrieb jede Aktion
 * die ganze, evtl. veraltete Firma zurück (ein neues Objekt konnte so
 * eine zeitgleiche Tarif- oder Kunden-Änderung verschlucken).
 */
export async function mergeCompany(before: Company, after: Company): Promise<Company> {
  const changed: Partial<Company> = {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof Company>;
  for (const k of keys) {
    // Neue Referenz zählt auch dann als Änderung, wenn die Aufrufer ein Objekt innerhalb der Liste verändert haben
    // (z. B. site.clientEmail = …): dann stimmen `before` und `after` inhaltlich schon überein.
    if (before[k] !== after[k] || JSON.stringify(before[k]) !== JSON.stringify(after[k])) {
      (changed as Record<string, unknown>)[k] = after[k];
    }
  }
  if (Object.keys(changed).length === 0) return before;
  const saved = await updateJson<Company>(companyPath(before.id), (cur) => ({ ...(cur || before), ...changed }));
  return saved || after;
}
