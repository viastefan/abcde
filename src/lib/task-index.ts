import { normalizeTask } from "@/lib/normalize";
import { getJson, listPaths, putJson } from "@/lib/store";
import type { Task } from "@/lib/types";

/**
 * Aufgaben einer Firma lesen, ohne die Aufgaben aller Firmen zu laden (19.12.2026).
 *
 * Vorher holte jede Abfrage jede Aufgabe aller Firmen einzeln aus dem Speicher und filterte
 * danach. Jetzt gibt es ein Verzeichnis (Aufgabe → Firma und Person). Es heilt sich selbst:
 * die Liste der Pfade ist ein einziger billiger Zugriff je 1.000 Aufgaben; was dort steht und
 * im Verzeichnis fehlt, wird einmal gelesen und nachgetragen, Gelöschtes fällt heraus. Keine
 * Stelle, die Aufgaben schreibt, muss das Verzeichnis kennen. Geht ein Eintrag durch
 * gleichzeitiges Schreiben verloren, wird er beim nächsten Lesen wieder nachgetragen.
 */
type Entry = { c: string; e: string };
type Index = { v: 1; map: Record<string, Entry> };
const INDEX = "tmax/task-index.json";
const PREFIX = "tmax/tasks/";
const idOf = (path: string) => /^tmax\/tasks\/([^/]+)\.json$/.exec(path)?.[1] || "";

async function readMany(ids: string[]): Promise<Task[]> {
  const out: Task[] = [];
  for (let i = 0; i < ids.length; i += 60) {
    const part = await Promise.all(ids.slice(i, i + 60).map((id) => getJson<Task>(`${PREFIX}${id}.json`).catch(() => null)));
    for (const t of part) if (t && typeof t === "object" && t.id) out.push(normalizeTask(t));
  }
  return out;
}

export async function tasksFor(want: { companyIds?: string[]; email?: string }): Promise<Task[]> {
  const companies = new Set((want.companyIds || []).filter(Boolean));
  const email = (want.email || "").toLowerCase();
  const [paths, stored] = await Promise.all([listPaths(PREFIX), getJson<Index>(INDEX).catch(() => null)]);
  const ids = paths.map(idOf).filter(Boolean);
  const map: Record<string, Entry> = stored?.v === 1 && stored.map ? { ...stored.map } : {};
  const live = new Set(ids);
  let dirty = false;
  for (const id of Object.keys(map)) if (!live.has(id)) { delete map[id]; dirty = true; }

  const have = new Map<string, Task>();
  const unknown = ids.filter((id) => !map[id]);
  for (const t of await readMany(unknown)) {
    have.set(t.id, t);
    map[t.id] = { c: t.companyId || "", e: (t.forEmail || "").toLowerCase() };
    dirty = true;
  }

  const wanted = ids.filter((id) => { const m = map[id]; return Boolean(m) && (companies.has(m.c) || (email !== "" && m.e === email)); });
  for (const t of await readMany(wanted.filter((id) => !have.has(id)))) {
    have.set(t.id, t);
    // Hat sich Firma oder Person geändert, das Verzeichnis nachziehen.
    const m = map[t.id]; const c = t.companyId || ""; const e = (t.forEmail || "").toLowerCase();
    if (!m || m.c !== c || m.e !== e) { map[t.id] = { c, e }; dirty = true; }
  }
  if (dirty) await putJson(INDEX, { v: 1, map } satisfies Index).catch(() => undefined);
  return wanted.map((id) => have.get(id)).filter((t): t is Task => Boolean(t));
}
