import { after } from "next/server";
import { companyById } from "./company";
import { berlinDateStr } from "./planist";
import { getRooms, markRoom } from "./rooms";
import { roomsNamed } from "./rooms-draft";
import type { RoomSheet } from "./rooms-data";
import { onSiteNameKey } from "./onsite";
import { tarifIdOf } from "./tarif";
import type { Company, Task, TaskArea } from "./types";

/**
 * Aufgaben und Räume gehören zusammen (Stefan, 26.12.2026, 22:23: „Aufgaben müssen mit Priorität logisch zusammenhängen, das System
 * erkennt das schlau"). Nichts davon wird gespeichert: Beim Lesen erkennt der Server, welcher Raum des Objekts in einer Aufgabe oder
 * einem Bereich steckt („Empfang wischen" → Empfang, C), hängt die Priorität an und sortiert danach. Schiebt die Leitung einen Raum
 * nach oben, rücken die Aufgaben dort sofort mit. Feste Regeln (lib/rooms-draft), ohne Sprachmodell und ohne Kosten.
 */
type Rooms = { id: string; name: string }[];
const low = (s: string) => s.trim().toLowerCase();

/** Kurz gemerkt: eine Liste mit vielen Aufgaben liest jedes Objekt nur einmal. */
const seen = new Map<string, { at: number; sheet: Promise<RoomSheet | null> }>();
async function sheetOf(company: Company, site: { id: string; name: string }): Promise<RoomSheet | null> {
  const key = `${company.id}/${site.id}`, have = seen.get(key);
  if (have && Date.now() - have.at < 20_000) return have.sheet;
  const sheet = getRooms(company, site).catch(() => null);
  if (seen.size > 400) seen.clear();
  seen.set(key, { at: Date.now(), sheet });
  return sheet;
}
const siteOf = (company: Company, name: string) => {
  const hit = company.sites?.find((s) => low(s.name) === low(name));
  return hit ? { id: hit.id, name: hit.name } : { id: onSiteNameKey(name), name: name.trim() };
};

/** Eine Aufgabe mit den Prioritäten der Räume, die in ihr stecken. */
export function linkTask(task: Task, rooms: Rooms): Task {
  if (!rooms.length) return task;
  const at = (text: string) => roomsNamed(text, rooms).map((r) => rooms.findIndex((x) => x.id === r.id)).filter((i) => i >= 0).sort((a, b) => a - b);
  const areas = (task.areas || []).map((a): TaskArea => {
    const i = at(a.label)[0];
    return i === undefined ? a : { ...a, room: { id: rooms[i].id, name: rooms[i].name, index: i } };
  });
  const open = areas.filter((a) => !a.done && a.room).map((a) => a.room!.index);
  const all = areas.filter((a) => a.room).map((a) => a.room!.index);
  // Es zählt, was noch offen ist: ist das WC fertig, rückt die Aufgabe auf den nächsten Raum. Nennt kein Bereich einen Raum, zählt der Titel.
  const pool = open.length ? open : all.length ? all : at(task.title);
  if (!pool.length) return task;
  const i = Math.min(...pool);
  const rank = (a: TaskArea) => (a.priority === "hoch" ? -1 : (a.room?.index ?? 99));
  return { ...task, room: { id: rooms[i].id, name: rooms[i].name, index: i }, areas: areas.map((a, n) => ({ a, n })).sort((x, y) => rank(x.a) - rank(y.a) || x.n - y.n).map((x) => x.a) };
}

/** Alle Aufgaben einer Liste verknüpfen. Ohne Plus gibt es keine Prioritäten, dann bleibt alles, wie es ist. */
export async function withRooms(tasks: Task[], known?: Company | null): Promise<Task[]> {
  const today = berlinDateStr(new Date());
  const companies = new Map<string, Company | null>(known ? [[known.id, known]] : []);
  for (const id of new Set(tasks.map((t) => t.companyId))) if (id && !companies.has(id)) companies.set(id, await companyById(id).catch(() => null));
  return Promise.all(tasks.map(async (t) => {
    const c = companies.get(t.companyId);
    // Längst Erledigtes braucht keine Reihenfolge mehr.
    if (!c || !t.siteName?.trim() || tarifIdOf(c) === "free" || (t.completedAt && t.date < today)) return t;
    const sheet = await sheetOf(c, siteOf(c, t.siteName));
    return sheet?.rooms.length ? linkTask(t, sheet.rooms) : t;
  }));
}

/** Tag, dann als wichtig Markiertes, dann feste Uhrzeiten, dann die Priorität des Raums. */
export function byPriority(x: Task, y: Task): number {
  return x.date.localeCompare(y.date)
    || Number(y.priority === "hoch") - Number(x.priority === "hoch")
    || (x.dueTime || "99").localeCompare(y.dueTime || "99")
    || (x.room?.index ?? 99) - (y.room?.index ?? 99);
}

/** Bleibt außer dem Raumnamen nur ein Putz-Wort übrig, ist der ganze Raum gemeint („Empfang reinigen", nicht „Seife im WC auffüllen"). */
const FILL = /^(?:und|die|der|das|den|im|in|alle|komplett|ganz|gründlich|einmal|reinig\w*|putz\w*|wisch\w*|saug\w*|säuber\w*|sauber|machen|desinfizier\w*|clean\w*|the)$/iu;
export function wholeRoom(label: string, rooms: Rooms): string | null {
  const hit = roomsNamed(label, rooms);
  if (hit.length !== 1) return null;
  const rest = label.replace(hit[0].text, " ").split(/[^\p{L}\d]+/u).filter((w) => w && !FILL.test(w));
  return rest.length ? null : hit[0].id;
}

/**
 * Ist ein Raum in den heutigen Aufgaben ganz abgehakt, gilt er auch in „Räume nach Priorität" als erledigt; wird der Haken
 * zurückgenommen, geht er wieder auf. Läuft nach der Antwort und darf das Abhaken nie aufhalten.
 */
export function syncRooms(before: Task | null, now: Task, who: { email: string; name: string }) {
  const today = berlinDateStr(new Date());
  if (!now.siteName || now.date > today) return;
  const was = new Map((before?.areas || []).map((a) => [a.id, a.done]));
  const turned = (now.areas || []).filter((a) => was.has(a.id) && was.get(a.id) !== a.done);
  if (!turned.length) return;
  after(async () => {
    try {
      const c = await companyById(now.companyId);
      if (!c || tarifIdOf(c) === "free") return;
      const site = siteOf(c, now.siteName!), sheet = await getRooms(c, site);
      for (const a of turned) {
        const id = wholeRoom(a.label, sheet.rooms);
        if (id) await markRoom(c.id, site, id, today, a.done, who);
      }
      seen.delete(`${c.id}/${site.id}`);
    } catch { /* die Aufgabe ist gespeichert, die Räume folgen beim nächsten Haken */ }
  });
}
