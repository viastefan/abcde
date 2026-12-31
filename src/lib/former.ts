import { homeInfo } from "./employers";
import { getJson, listJson, putJson } from "./store";
import type { StoredUser } from "./types";

/**
 * Ehemalige einer Firma (31.12.2026). Geht jemand, wird entfernt oder löscht das eigene Konto, bleiben die Arbeitszeiten
 * bei der Firma: Sie muss sie aufbewahren (MiLoG § 17 mindestens zwei Jahre, für Lohn und Steuer länger). Bis dahin waren sie zwar
 * noch gespeichert, aber über keine Ansicht und keinen Export mehr zu erreichen, weil die Person kein Mitglied mehr war.
 * Gemerkt wird nur, was die Zeiten lesbar macht: Name, Adresse als Schlüssel und wem alte Zeiten ohne Firmen-Vermerk gehören.
 */
export type Former = {
  companyId: string; email: string; name: string; memberRole?: string; at: string; why: "ausgetreten" | "entfernt" | "konto-geloescht";
  homeCompanyId?: string; homeSince?: string; homeUntil?: string;
};

const low = (s: string) => s.trim().toLowerCase();
const prefix = (companyId: string) => `tmax/former/${companyId}/`;
const path = (companyId: string, email: string) => `${prefix(companyId)}${encodeURIComponent(low(email))}.json`;

export const formerAt = (companyId: string, email: string) => getJson<Former>(path(companyId, email));

export async function rememberFormer(companyId: string, u: StoredUser, why: Former["why"], at = new Date().toISOString()): Promise<void> {
  const home = homeInfo(u);
  // Nur eine Stelle bisher: dann gehören die Zeiten ohne Vermerk hierher.
  await putJson(path(companyId, u.email), { companyId, email: low(u.email), name: u.name, memberRole: u.memberRole, at, why, ...home, homeCompanyId: home.homeCompanyId || companyId, homeUntil: home.homeUntil || at } satisfies Former);
}

export const listFormer = (companyId: string) => listJson<Former>(prefix(companyId));

/** Alle, die für die Firma gearbeitet haben: das Team von heute und die Ehemaligen, je Adresse einmal, ohne Auftraggeber. */
export async function withFormer<T extends { email: string; name: string }>(companyId: string, team: T[]): Promise<(T | { email: string; name: string; former: true })[]> {
  const here = new Set(team.map((p) => low(p.email)));
  const gone = (await listFormer(companyId)).filter((f) => !here.has(f.email) && f.memberRole !== "client").sort((a, b) => a.name.localeCompare(b.name));
  return [...team, ...gone.map((f) => ({ email: f.email, name: f.name, former: true as const }))];
}
