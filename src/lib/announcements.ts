import { randomUUID } from "crypto";
import { getJson, listJson, listPaths, putJson } from "./store";
import type { Announcement } from "./types";

/**
 * Ansagen der Leitung mit Lesebestätigung (Stefan, 22.12.2026). Die Rundnachricht ging bisher nur als Hinweis
 * raus und war danach nicht mehr zu sehen; wer sie gelesen hat, wusste niemand.
 * Jetzt bleibt sie als Ansage stehen. Jede Bestätigung ist ein eigener kleiner Eintrag:
 * nichts wird überschrieben, also geht auch bei vielen gleichzeitigen Bestätigungen keine verloren.
 */
const enc = encodeURIComponent;
const dir = (companyId: string) => `tmax/ansagen/${companyId}/`;
const readDir = (companyId: string, id: string) => `tmax/ansagen-gelesen/${companyId}/${id}/`;
const KEEP_DAYS = 45;

export async function createAnnouncement(o: { companyId: string; fromEmail: string; fromName: string; body: string; to: string[] }): Promise<Announcement> {
  const a: Announcement = { id: randomUUID(), companyId: o.companyId, fromEmail: o.fromEmail, fromName: o.fromName, body: o.body, createdAt: new Date().toISOString(), to: o.to };
  await putJson(`${dir(o.companyId)}${a.id}.json`, a);
  return a;
}

/** Die Ansagen der letzten Wochen, neueste zuerst. */
export async function listAnnouncements(companyId: string): Promise<Announcement[]> {
  const since = Date.now() - KEEP_DAYS * 86_400_000;
  return (await listJson<Announcement>(dir(companyId)))
    .filter((a) => a && a.id && new Date(a.createdAt).getTime() > since)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20);
}

export const announcementById = (companyId: string, id: string) => getJson<Announcement>(`${dir(companyId)}${id}.json`);

/**
 * „Gelesen" bestätigen. Der Zeitpunkt steht im Dateinamen (<person>~<ms>.json): so reicht zum Auswerten
 * ein einziger Listen-Aufruf je Ansage. Zweimal bestätigen ändert nichts am ersten Zeitpunkt.
 */
export async function confirmRead(companyId: string, id: string, email: string): Promise<string> {
  const had = (await readersOf(companyId, id))[email.toLowerCase()];
  if (had) return had;
  const now = Date.now();
  await putJson(`${readDir(companyId, id)}${enc(email.toLowerCase())}~${now}.json`, { at: new Date(now).toISOString() });
  return new Date(now).toISOString();
}

/** Wer hat bestätigt: E-Mail → Zeitpunkt (bei doppeltem Eintrag der früheste). */
export async function readersOf(companyId: string, id: string): Promise<Record<string, string>> {
  const out: Record<string, number> = {};
  for (const p of await listPaths(readDir(companyId, id))) {
    const name = (p.split("/").pop() || "").replace(/\.json$/, "");
    const cut = name.lastIndexOf("~");
    const ms = Number(name.slice(cut + 1));
    if (cut < 1 || !Number.isFinite(ms) || ms <= 0) continue;
    let email = "";
    try { email = decodeURIComponent(name.slice(0, cut)).toLowerCase(); } catch { continue; }
    if (!out[email] || ms < out[email]) out[email] = ms;
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, new Date(v).toISOString()]));
}
