/**
 * Start nur am Objekt (Stefan, 28.12. und 29.12.2026: „soll sich gar nicht erst einschalten
 * lassen, wenn es nicht im Umkreis von 1 Kilometer ist").
 *
 * Regeln:
 *  - Die Firma wählt: „objekt" (nur im Radius des Objekts), „km" (bis 1 km, Standard), „frei" (nur markieren).
 *  - Geprüft wird nur gegen einen genauen Punkt. Ein Objekt, das nur den Ort kennt („Altötting"),
 *    sperrt niemanden aus: die Ortsmitte liegt oft Kilometer daneben. Die Leitung bekommt dann den Hinweis,
 *    den Punkt zu setzen.
 *  - Die gemessene Ungenauigkeit des Handys zählt zugunsten der Person (höchstens 250 m).
 *  - Zu weit weg: kein Start. Die App fragt, was los ist. Angestellte bitten die Leitung um eine
 *    einmalige Freigabe; wer die Firma führt, gibt sich mit einem Grund selbst frei. Beides steht an der Schicht.
 *  - Beispiel-Firmen bleiben frei (ihre Objekte stehen an festen Orten), offline Erfasstes geht nie verloren.
 *  - Der Start bleibt ein Tipp eines Menschen. Nichts startet von selbst, auch nicht bei der Ankunft.
 */
import { distanceMeters } from "./geo";
import { deleteJson, getJson, listJson, putJson, updateJson } from "./store";
import type { Company, GeoPoint, JobSite } from "./types";

export type StartRule = "objekt" | "km" | "frei";
export const START_KM_M = 1000;
/** So viel Messfehler rechnen wir der Person höchstens gut. */
const MAX_BONUS_M = 250;

export function startRuleOf(company: Pick<Company, "startRule" | "locationRequired"> | null | undefined): StartRule {
  if (!company || company.locationRequired === false) return "frei";
  return company.startRule === "objekt" ? "objekt" : "km";
}

/** Hausnummer im freien Adresstext, die keine Postleitzahl ist. */
const hasHouseNumber = (address?: string) => /(^|[^\d])\d{1,3}[a-z]?(?!\d)/i.test((address || "").replace(/\b\d{4,5}\b/g, " "));

/** Kennt das Objekt einen genauen Punkt? Nur dann taugt er für Entfernung und Sperre. */
export function sitePrecise(site: Pick<JobSite, "lat" | "lng" | "street" | "address" | "pinned"> | null | undefined): boolean {
  if (!site || typeof site.lat !== "number" || typeof site.lng !== "number" || (!site.lat && !site.lng)) return false;
  return Boolean(site.pinned || (site.street || "").trim() || hasHouseNumber(site.address));
}

export function startLimitM(rule: StartRule, site: Pick<JobSite, "radiusM">): number | null {
  if (rule === "frei") return null;
  return rule === "objekt" ? Math.max(100, site.radiusM || 0) : Math.max(START_KM_M, site.radiusM || 0);
}

export type StartCheck =
  | { ok: true; distanceM?: number; limitM?: number; needsPin?: boolean }
  | { ok: false; reason: "need-location" | "too-far"; distanceM?: number; limitM: number };

/** Darf hier gestartet werden? Reine Rechnung, ohne Speicher. */
export function checkStart(opts: { company: Company | null; site: JobSite | null; geo?: GeoPoint; offline?: boolean }): StartCheck {
  const { company, site, geo } = opts;
  if (!company || company.demo || opts.offline || !site) return { ok: true };
  const limitM = startLimitM(startRuleOf(company), site);
  if (limitM === null) return { ok: true };
  if (!sitePrecise(site)) return { ok: true, needsPin: true };
  if (!geo) return { ok: false, reason: "need-location", limitM };
  const raw = distanceMeters(geo, site);
  const distanceM = Math.round(raw);
  const fair = Math.max(0, raw - Math.min(geo.accuracy || 0, MAX_BONUS_M));
  return fair <= limitM ? { ok: true, distanceM, limitM } : { ok: false, reason: "too-far", distanceM, limitM };
}

/** Standort aus einer Anfrage: nur mögliche Werte. */
export function cleanPoint(input: unknown): GeoPoint | undefined {
  const g = (input && typeof input === "object" ? input : {}) as { lat?: unknown; lng?: unknown; accuracy?: unknown };
  if (typeof g.lat !== "number" || typeof g.lng !== "number" || !Number.isFinite(g.lat) || !Number.isFinite(g.lng)) return undefined;
  if (g.lat < -90 || g.lat > 90 || g.lng < -180 || g.lng > 180 || (!g.lat && !g.lng)) return undefined;
  const accuracy = typeof g.accuracy === "number" && Number.isFinite(g.accuracy) && g.accuracy >= 0 && g.accuracy <= 100000 ? g.accuracy : undefined;
  return { lat: g.lat, lng: g.lng, accuracy, at: new Date().toISOString() };
}

/** „850 m" oder „2,3 km". */
export function farText(m: number): string {
  return m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0).replace(".", ",")} km`;
}

// ── Gründe und Freigaben ────────────────────────────────────────────

/** Fertige Antworten auf „Du bist nicht am Objekt. Was ist los?" */
export const FAR_REASONS = [
  { id: "unterwegs", label: "Ich bin noch unterwegs" },
  { id: "punkt", label: "Ich bin da, der Punkt stimmt nicht" },
  { id: "woanders", label: "Ich arbeite heute woanders" },
  { id: "objekt", label: "Falsches Objekt gewählt" },
] as const;
/** Vor der geplanten Zeit anfangen (Stefan, 01.01.2027, 14:24): dieselbe einmalige Freigabe, nur mit anderem Grund. Gilt nie für einen Start weit weg. */
export const EARLY_ASK = "frueher";
/** Kein Einsatz im Plan: Angestellte bitten um eine einmalige Freigabe für heute an diesem Objekt (Stefan, 02.01.2027). */
export const PLAN_ASK = "ohne-plan";
export type FarReason = (typeof FAR_REASONS)[number]["id"] | typeof EARLY_ASK | typeof PLAN_ASK;
export const isFarReason = (v: unknown): v is FarReason => FAR_REASONS.some((r) => r.id === v);
export const farReasonLabel = (id: string) => id === EARLY_ASK ? "Möchte früher anfangen" : id === PLAN_ASK ? "Kein Einsatz geplant" : FAR_REASONS.find((r) => r.id === id)?.label || "Anderer Grund";

export type StartRelease = {
  id: string;
  companyId: string;
  userEmail: string;
  userName: string;
  site: string;
  why: FarReason;
  note?: string;
  geo?: GeoPoint;
  distanceM?: number;
  at: string;
  status: "offen" | "frei" | "nein";
  by?: string;
  byName?: string;
  decidedAt?: string;
  usedAt?: string;
  /** Nur bei „früher": der geplante Einsatz, was Nello dazu geprüft hat und ob schon einmal nachgefragt wurde. */
  plan?: { entryId: string; date: string; startTime: string; endTime?: string };
  check?: { ok: boolean; text: string };
  remindedAt?: string;
};

/** Eine Freigabe gilt bis zum Ende des Tages, höchstens 12 Stunden, und genau einmal. */
const RELEASE_MS = 12 * 3600_000;
const prefix = (companyId: string) => `tmax/startfrei/${companyId}/`;
const path = (companyId: string, id: string) => `${prefix(companyId)}${id}.json`;
const low = (s: string) => s.trim().toLowerCase();
const fresh = (r: StartRelease, now = Date.now()) => now - Date.parse(r.at) < RELEASE_MS;

export async function listReleases(companyId: string): Promise<StartRelease[]> {
  const all = await listJson<StartRelease>(prefix(companyId));
  // Altes räumt sich selbst weg: nach einer Woche braucht es niemand mehr, es steht an der Schicht.
  const old = all.filter((r) => Date.now() - Date.parse(r.at) > 7 * 86400_000);
  await Promise.all(old.map((r) => deleteJson(path(companyId, r.id)).catch(() => undefined)));
  return all.filter((r) => !old.includes(r)).sort((a, b) => b.at.localeCompare(a.at));
}

export async function askRelease(r: Omit<StartRelease, "at" | "status">): Promise<StartRelease> {
  // Eine offene Bitte je Person und Objekt: wer zweimal tippt, fragt nicht zweimal.
  const open = (await listReleases(r.companyId)).find((x) => x.status === "offen" && low(x.userEmail) === low(r.userEmail) && low(x.site) === low(r.site) && (x.why === EARLY_ASK) === (r.why === EARLY_ASK) && fresh(x));
  const rec: StartRelease = { ...(open || {}), ...r, id: open?.id || r.id, at: new Date().toISOString(), status: "offen" };
  await putJson(path(r.companyId, rec.id), rec);
  return rec;
}

export async function decideRelease(companyId: string, id: string, ok: boolean, by: { email: string; name: string }): Promise<StartRelease | null> {
  let changed = false;
  const rec = await updateJson<StartRelease>(path(companyId, id), (cur) => {
    if (!cur || cur.status !== "offen") return undefined;
    changed = true;
    return { ...cur, status: ok ? "frei" : "nein", by: low(by.email), byName: by.name, decidedAt: new Date().toISOString() };
  });
  return changed ? rec : null;
}

export const getRelease = (companyId: string, id: string) => getJson<StartRelease>(path(companyId, id));

/** Gültige, unverbrauchte Freigabe für diese Person an diesem Objekt. */
export async function freeRelease(companyId: string, email: string, site: string, early = false): Promise<StartRelease | null> {
  return (await listReleases(companyId)).find((r) => r.status === "frei" && (r.why === EARLY_ASK) === early && !r.usedAt && low(r.userEmail) === low(email) && low(r.site) === low(site) && fresh(r)) || null;
}

export async function useRelease(r: StartRelease): Promise<boolean> {
  let mine = false;
  await updateJson<StartRelease>(path(r.companyId, r.id), (cur) => {
    if (!cur || cur.usedAt || cur.status !== "frei") return undefined;
    mine = true;
    return { ...cur, usedAt: new Date().toISOString() };
  });
  return mine;
}

/** So lange wartet eine Bitte um einen früheren Start, bevor Nello die Leitung ein zweites Mal fragt. */
export const REMIND_AFTER_MS = 5 * 60_000;
/** Einmal nachfragen, nie öfter. Gibt die Bitte zurück, wenn jetzt nachgefragt werden soll. */
export async function takeReminder(companyId: string, id: string): Promise<StartRelease | null> {
  let due = false;
  const rec = await updateJson<StartRelease>(path(companyId, id), (cur) => {
    if (!cur || cur.status !== "offen" || cur.remindedAt || Date.now() - Date.parse(cur.at) < REMIND_AFTER_MS) return undefined;
    due = true;
    return { ...cur, remindedAt: new Date().toISOString() };
  });
  return due ? rec : null;
}
