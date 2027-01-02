/**
 * Leitung am Objekt (Stefan, 02.01.2027: „Admin zum Objekt hinzufügen").
 *
 * Ein Objekt kann mehrere Leitungen tragen: wer dort Ansprechperson ist. Das ist eine ZUORDNUNG, kein Recht:
 * - Eintragen lässt sich nur, wer die Firma ohnehin führt (Inhaberin oder eingeladener Admin). Eine Kraft oder ein
 *   Auftraggeber wird hier nie zur Leitung; Admin-Zugang vergibt weiter nur die Inhaberin per Einladung.
 * - Die Rechte kommen weiter allein aus der Rolle (`adminCompanyOf`, `leadsCompany`). Wer hier steht, darf nicht mehr
 *   und nicht weniger als vorher.
 * - Gespeichert wird die Adresse am Objekt (`JobSite.leads`), klein geschrieben, ohne Doppelte.
 *
 * Reine Rechnung ohne Speicher, damit sie sich ohne Server prüfen lässt: `scripts/objekt-leitung-check.ts`.
 */
import type { Company, JobSite } from "./types";

/** Mehr Leitungen je Objekt sind kein Überblick mehr. */
export const MAX_SITE_LEADS = 6;

export type LeadPerson = { email: string; memberRole?: string };

const low = (s: string) => s.trim().toLowerCase();

/** Darf diese Person ein Objekt der Firma leiten? Nur Inhaberin und Admins. */
export function mayLeadSite(company: Pick<Company, "ownerEmail">, person: LeadPerson | null | undefined): boolean {
  if (!person?.email) return false;
  return low(person.email) === low(company.ownerEmail) || person.memberRole === "admin";
}

/** Objekt über Kennung oder Namen finden (die Apps kennen teils nur den Namen). */
export function findSite(sites: JobSite[] | undefined, ref: { siteId?: unknown; site?: unknown }): JobSite | undefined {
  const id = typeof ref.siteId === "string" ? ref.siteId : "";
  const name = typeof ref.site === "string" ? low(ref.site) : "";
  return (sites || []).find((s) => (id ? s.id === id : Boolean(name) && low(s.name) === name));
}

export type SetLeadResult =
  | { ok: true; sites: JobSite[]; site: JobSite; leads: string[]; changed: boolean }
  | { ok: false; status: number; error: string };

/**
 * Leitung an einem Objekt eintragen oder austragen. `person` ist das Mitglied aus Sicht dieser Firma (null = gehört
 * nicht dazu). Austragen geht immer, auch wenn die Person inzwischen keine Leitung mehr ist.
 */
export function setSiteLead(company: Pick<Company, "ownerEmail" | "sites">, ref: { siteId?: unknown; site?: unknown }, email: string, on: boolean, person: LeadPerson | null): SetLeadResult {
  const mail = low(email);
  const site = findSite(company.sites, ref);
  if (!site) return { ok: false, status: 404, error: "Objekt nicht gefunden." };
  if (!mail) return { ok: false, status: 400, error: "E-Mail wird gebraucht." };
  const before = (site.leads || []).map(low);
  let leads = before.filter((e) => e !== mail);
  if (on) {
    if (!person) return { ok: false, status: 404, error: "Diese Person ist kein Mitglied deiner Firma." };
    if (!mayLeadSite(company, person)) {
      return { ok: false, status: 400, error: "Ein Objekt leitet nur, wer die Firma mitführt. Lade die Person zuerst als Admin ein." };
    }
    if (!before.includes(mail) && before.length >= MAX_SITE_LEADS) {
      return { ok: false, status: 400, error: `Ein Objekt hat höchstens ${MAX_SITE_LEADS} Leitungen.` };
    }
    leads = [...leads, mail];
  }
  const changed = leads.length !== before.length || leads.some((e, i) => e !== before[i]);
  const next: JobSite = { ...site };
  if (leads.length) next.leads = leads;
  else delete next.leads;
  return { ok: true, sites: (company.sites || []).map((s) => (s === site ? next : s)), site: next, leads, changed };
}

/** Zugang beendet oder Admin entfernt: die Person steht an keinem Objekt mehr als Leitung. null = nichts zu ändern. */
export function dropLeadEverywhere(sites: JobSite[] | undefined, email: string): JobSite[] | null {
  const mail = low(email);
  if (!(sites || []).some((s) => (s.leads || []).some((e) => low(e) === mail))) return null;
  return (sites || []).map((s) => {
    if (!s.leads) return s;
    const rest = s.leads.filter((e) => low(e) !== mail);
    const next: JobSite = { ...s };
    if (rest.length) next.leads = rest;
    else delete next.leads;
    return next;
  });
}

/** Für Auftraggeber: Objekte ohne die Adressen der Leitungen. */
export function withoutLeads<T extends { leads?: string[] }>(site: T): T {
  if (!site.leads) return site;
  const { leads: _l, ...rest } = site;
  return rest as T;
}
