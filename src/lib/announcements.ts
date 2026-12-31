import { randomUUID } from "crypto";
import { deleteJson, getJson, listJson, listPaths, putJson, updateJson } from "./store";
import { notifyUser } from "./notify";
import type { Announcement } from "./types";

/**
 * Ansagen der Leitung mit Lesebestätigung (Stefan, 22.12.2026). Die Rundnachricht ging bisher nur als Hinweis
 * raus und war danach nicht mehr zu sehen; wer sie gelesen hat, wusste niemand.
 * Jetzt bleibt sie als Ansage stehen. Jede Bestätigung ist ein eigener kleiner Eintrag:
 * nichts wird überschrieben, also geht auch bei vielen gleichzeitigen Bestätigungen keine verloren.
 *
 * Ausgebaut am 26.12.2026 (11:00): Überschrift, „Wichtig", nur für bestimmte Objekte oder Personen, später senden, gültig bis,
 * Frage mit Antworten zum Antippen, an Offene erinnern, zurückziehen. Alte Ansagen haben die neuen Felder nicht und gelten wie bisher.
 */
const enc = encodeURIComponent;
const dir = (companyId: string) => `tmax/ansagen/${companyId}/`;
const pathOf = (companyId: string, id: string) => `${dir(companyId)}${id}.json`;
const readDir = (companyId: string, id: string) => `tmax/ansagen-gelesen/${companyId}/${id}/`;
const KEEP_DAYS = 45;
/** Frühestens nach so vielen Stunden darf an dieselbe Ansage wieder erinnert werden. */
const REMIND_HOURS = 3;

export type NewAnnouncement = Pick<Announcement, "companyId" | "fromEmail" | "fromName" | "body" | "to"> & Partial<Pick<Announcement, "title" | "important" | "sites" | "people" | "publishAt" | "until" | "options">>;

const short = (s: string) => (s.length > 140 ? `${s.slice(0, 140)}…` : s);
async function tell(a: Announcement, to: string[], reminder = false) {
  const title = reminder ? `Erinnerung: ${a.title || `Ansage von ${a.fromName}`}` : a.title || (a.important ? `Wichtig: Ansage von ${a.fromName}` : `Team-Nachricht von ${a.fromName}`);
  await Promise.all(to.map((userEmail) => notifyUser({ userEmail, companyId: a.companyId, kind: "chat.message", title, body: short(a.body), ref: { type: "announcement", id: a.id, email: a.fromEmail } }).catch(() => undefined)));
}

/** Legt eine Ansage an. Ohne Termin geht sie sofort raus, sonst zur gewünschten Zeit (`sendDue`). */
export async function createAnnouncement(o: NewAnnouncement): Promise<Announcement> {
  const now = new Date().toISOString();
  const later = Boolean(o.publishAt && o.publishAt > now);
  const clean = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== false && !(Array.isArray(v) && !v.length))) as NewAnnouncement;
  const a: Announcement = { ...clean, to: o.to, id: randomUUID(), createdAt: now, ...(later ? {} : { publishAt: undefined, sentAt: now }) };
  await putJson(pathOf(o.companyId, a.id), a);
  if (!later) await tell(a, a.to);
  return a;
}

/** Wann sie beim Team ankam: für Reihenfolge und Anzeige. */
export const sentTime = (a: Announcement) => a.sentAt || a.publishAt || a.createdAt;
/** Noch geplant, also nur für die Leitung zu sehen. Alte Ansagen ohne `sentAt` gelten als gesendet. */
export const isPlanned = (a: Announcement) => Boolean(a.publishAt && !a.sentAt);
export const isOver = (a: Announcement, today: string) => Boolean(a.until && a.until < today);

/** Die Ansagen der letzten Wochen, neueste zuerst. */
export async function listAnnouncements(companyId: string): Promise<Announcement[]> {
  const since = Date.now() - KEEP_DAYS * 86_400_000;
  return (await listJson<Announcement>(dir(companyId)))
    .filter((a) => a && a.id && new Date(sentTime(a)).getTime() > since)
    .sort((a, b) => sentTime(b).localeCompare(sentTime(a)))
    .slice(0, 30);
}

export const announcementById = (companyId: string, id: string) => getJson<Announcement>(pathOf(companyId, id));

/**
 * Geplante Ansagen, deren Zeit da ist, gehen raus; „Wichtig" erinnert nach einem Tag einmal von selbst alle, die noch offen sind.
 * Läuft im Hintergrund und bei jedem Öffnen der Ansagen. Wer zuerst kommt, setzt den Zeitpunkt; so geht nichts doppelt raus.
 */
export async function sendDue(companyId: string, list?: Announcement[]): Promise<number> {
  const now = new Date().toISOString();
  let n = 0;
  for (const a of list || (await listAnnouncements(companyId))) {
    if (isPlanned(a) && a.publishAt! <= now) {
      let mine = false;
      await updateJson<Announcement>(pathOf(companyId, a.id), (cur) => { mine = Boolean(cur && !cur.sentAt); return mine ? { ...cur!, sentAt: now } : undefined; });
      if (mine) { a.sentAt = now; await tell(a, a.to); n++; }
    } else if (a.important && a.sentAt && !a.autoRemindedAt && !isOver(a, now.slice(0, 10)) && Date.now() - new Date(a.sentAt).getTime() > 24 * 3_600_000) {
      let mine = false;
      await updateJson<Announcement>(pathOf(companyId, a.id), (cur) => { mine = Boolean(cur && !cur.autoRemindedAt); return mine ? { ...cur!, autoRemindedAt: now, remindedAt: now } : undefined; });
      if (mine) {
        const { at } = await readersOf(companyId, a.id);
        a.autoRemindedAt = a.remindedAt = now;
        await tell(a, a.to.filter((e) => !at[e]), true);
      }
    }
  }
  return n;
}

export const canRemind = (a: Announcement) => !isPlanned(a) && (!a.remindedAt || Date.now() - new Date(a.remindedAt).getTime() > REMIND_HOURS * 3_600_000);

/** Alle erinnern, die noch nicht bestätigt haben. Gibt zurück, wie viele es waren. */
export async function remindOpen(a: Announcement, stillHere: (email: string) => boolean): Promise<number> {
  const { at } = await readersOf(a.companyId, a.id);
  const open = a.to.filter((e) => !at[e] && stillHere(e));
  if (!open.length) return 0;
  let mine = false;
  await updateJson<Announcement>(pathOf(a.companyId, a.id), (cur) => { mine = Boolean(cur && canRemind(cur)); return mine ? { ...cur!, remindedAt: new Date().toISOString() } : undefined; });
  if (!mine) return 0;
  await tell(a, open, true);
  return open.length;
}

/** Zurückziehen: die Ansage verschwindet bei allen. Die Bestätigungen gehen mit. */
export async function removeAnnouncement(companyId: string, id: string): Promise<void> {
  await deleteJson(pathOf(companyId, id));
  for (const p of await listPaths(readDir(companyId, id))) await deleteJson(p).catch(() => undefined);
}

/**
 * „Gelesen" bestätigen, bei einer Frage mit Antwort. Der Zeitpunkt steht im Dateinamen (<person>~<ms>.json oder
 * <person>~<ms>~<antwort>.json): so reicht zum Auswerten ein einziger Listen-Aufruf je Ansage. Zweimal bestätigen
 * ändert nichts am ersten Zeitpunkt; bei einer Frage zählt die letzte Antwort.
 */
export async function confirmRead(companyId: string, id: string, email: string, choice?: number): Promise<string> {
  const mail = email.toLowerCase();
  const { at, votes } = await readersOf(companyId, id);
  if (at[mail] && (choice === undefined || votes[mail] === choice)) return at[mail];
  const now = Date.now();
  await putJson(`${readDir(companyId, id)}${enc(mail)}~${now}${choice === undefined ? "" : `~${choice}`}.json`, { at: new Date(now).toISOString(), ...(choice === undefined ? {} : { choice }) });
  return at[mail] || new Date(now).toISOString();
}

/** Wer hat bestätigt: E-Mail → erster Zeitpunkt, dazu die letzte Antwort auf eine Frage. */
export async function readersOf(companyId: string, id: string): Promise<{ at: Record<string, string>; votes: Record<string, number> }> {
  const first: Record<string, number> = {}, last: Record<string, number> = {}, votes: Record<string, number> = {};
  for (const p of await listPaths(readDir(companyId, id))) {
    const m = /^(.+?)~(\d{10,})(?:~(\d))?$/.exec((p.split("/").pop() || "").replace(/\.json$/, ""));
    if (!m) continue;
    const ms = Number(m[2]);
    let email = "";
    try { email = decodeURIComponent(m[1]).toLowerCase(); } catch { continue; }
    if (!first[email] || ms < first[email]) first[email] = ms;
    if (m[3] !== undefined && (!last[email] || ms >= last[email])) { last[email] = ms; votes[email] = Number(m[3]); }
  }
  return { at: Object.fromEntries(Object.entries(first).map(([k, v]) => [k, new Date(v).toISOString()])), votes };
}
