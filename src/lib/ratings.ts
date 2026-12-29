/**
 * Bewertungen (Stefan, 28.12.2026, 14:26: „bewertungssystem in der App ausbauen"): Wie sauber finden es die Leute, die dort arbeiten?
 * Sie kommen vom Raum-Schild (ohne Konto) und vom Auftraggeber (mit Konto). Regeln:
 *  - Bewertet wird ein Raum oder ein Objekt, nie eine Person. Keine Rangliste, keine Automatik gegen jemanden.
 *  - Punkte und Lob gibt nur die Leitung weiter, mit einem Tipp. Sonst könnte sich jemand am eigenen Schild selbst bewerten.
 *  - Nichts davon ist öffentlich. Auf der Seite am Schild steht kein Schnitt.
 *  - Nach 13 Monaten sind sie weg.
 */
import { randomUUID } from "crypto";
import { BAD_TAGS, GOOD_TAGS, type RatingTag } from "./rating-tags";
import { starterRooms } from "./rooms-data";
import { deleteJson, listJson, putJson, updateJson } from "./store";

export type Rating = {
  id: string; companyId: string; site: string; room?: string; stars: number; tags?: RatingTag[]; text?: string;
  source: "schild" | "kunde"; byName?: string; byEmail?: string; at: string; day: string;
  /** Die Leitung hat das Lob weitergegeben: wann und an wie viele. */
  praised?: { at: string; to: number };
  /** Daraus wurde eine Beanstandung zum Nachbessern. */
  complaint?: string;
};
const dir = (companyId: string) => `tmax/bewertungen/${companyId}/`;
export const ratingPath = (companyId: string, id: string) => `${dir(companyId)}${id}.json`;
const KEEP = 396 * 86400_000, DAY = 86400_000;

export const cleanStars = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5 ? (v as number) : null);
export const cleanTags = (v: unknown, stars: number): RatingTag[] => (Array.isArray(v) ? (stars >= 4 ? GOOD_TAGS : BAD_TAGS).filter((t) => v.includes(t)) : []);
export const cleanText = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 400) : "");

export async function newRating(r: Omit<Rating, "id" | "at">): Promise<Rating> {
  const out: Rating = { ...r, id: randomUUID(), at: new Date().toISOString() };
  await putJson(ratingPath(r.companyId, out.id), out);
  return out;
}
/** Dieselbe Bewertung ändern statt eine zweite anzulegen. Nur am selben Tag und solange `ok` zustimmt. */
export async function changeRating(companyId: string, id: string, ok: (r: Rating) => boolean, patch: Pick<Rating, "stars" | "tags" | "text">): Promise<Rating | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  let done = false;
  const next = await updateJson<Rating>(ratingPath(companyId, id), (cur) => {
    done = Boolean(cur && ok(cur));
    return cur && done ? { ...cur, stars: patch.stars, tags: patch.tags?.length ? patch.tags : undefined, text: patch.text || undefined } : undefined;
  });
  return done ? next : null;
}
export async function listRatings(companyId: string): Promise<Rating[]> {
  const all = await listJson<Rating>(dir(companyId)), old = Date.now() - KEEP;
  for (const r of all) if (Date.parse(r.at) < old) void deleteJson(ratingPath(companyId, r.id)).catch(() => undefined);
  return all.filter((r) => Date.parse(r.at) >= old).sort((a, b) => b.at.localeCompare(a.at));
}

/** Beispiel-Firma: ein Vierteljahr Bewertungen, damit man sieht, wie es aussieht. */
export async function demoRatings(companyId: string, sites: string[]): Promise<Rating[]> {
  const SAY: [number, RatingTag[], string][] = [
    [5, ["frisch", "ordentlich"], "Heute richtig schön hier. Danke!"], [4, ["ordentlich"], ""], [5, ["glanz"], ""], [2, ["vergessen"], ""], [5, [], ""], [4, ["voll"], "Papier war sogar nachgefüllt."],
    [3, ["staub"], "Auf den Fensterbänken liegt noch Staub."], [5, ["frisch"], ""], [4, [], ""], [5, ["glanz", "frisch"], "So darf es bleiben."], [2, ["muell"], "Der Eimer war seit gestern voll."], [5, ["ordentlich"], ""],
  ];
  const out: Rating[] = [];
  for (let i = 0; i < 40; i++) {
    const site = sites[(i * 7) % Math.max(1, Math.min(4, sites.length))];
    if (!site) break;
    // Früher etwas schwächer, damit der Verlauf nach oben zeigt.
    const [n, tags, text] = SAY[(i * 5) % SAY.length], rooms = starterRooms(site);
    const stars = i > 14 ? Math.max(1, n - (i % 2)) : n < 4 && i > 2 && i % 4 ? 4 : n;
    const at = new Date(Date.now() - Math.round(i * 2.9 * DAY) - (3 + (i % 5)) * 3600_000).toISOString();
    const fit = (stars >= 4 ? GOOD_TAGS : BAD_TAGS).filter((t) => tags.includes(t)), say = (n >= 4) === (stars >= 4) && i < 12 ? text : "";
    out.push({ id: randomUUID(), companyId, site, room: rooms[(i * 3) % rooms.length], stars, ...(fit.length ? { tags: fit } : {}), ...(say ? { text: say } : {}), source: "schild", at, day: at.slice(0, 10) });
  }
  await Promise.all(out.map((r) => putJson(ratingPath(companyId, r.id), r)));
  return out;
}

const avg = (r: Rating[]) => (r.length ? Math.round((r.reduce((s, x) => s + x.stars, 0) / r.length) * 10) / 10 : null);
export type RatingRow = { name: string; avg: number; count: number };
/** Eine Rechnung für Web, iPhone und Android. Zeitraum: 90 Tage, dazu der Vergleich mit den 90 davor und zwölf Wochen Verlauf. */
export function ratingSummary(all: Rating[], now = Date.now()) {
  const within = (r: Rating, from: number, to: number) => { const t = Date.parse(r.at); return t > now - from * DAY && t <= now - to * DAY; };
  const cur = all.filter((r) => within(r, 90, 0)), before = all.filter((r) => within(r, 180, 90));
  const group = (list: Rating[], key: (r: Rating) => string | undefined): RatingRow[] => {
    const m = new Map<string, Rating[]>();
    for (const r of list) { const k = key(r); if (k) m.set(k, [...(m.get(k) || []), r]); }
    // Das Schwächste zuerst: dort gibt es etwas zu tun.
    return [...m].map(([name, rs]) => ({ name, avg: avg(rs)!, count: rs.length })).sort((a, b) => a.avg - b.avg || b.count - a.count);
  };
  return {
    avg: avg(cur), count: cur.length, before: before.length >= 3 ? avg(before) : null,
    dist: [5, 4, 3, 2, 1].map((s) => cur.filter((r) => r.stars === s).length),
    weeks: Array.from({ length: 12 }, (_, i) => avg(all.filter((r) => within(r, (12 - i) * 7, (11 - i) * 7)))),
    sites: group(cur, (r) => r.site).map((s) => ({ ...s, rooms: group(cur.filter((r) => r.site === s.name), (r) => r.room) })),
  };
}
export type RatingSummary = ReturnType<typeof ratingSummary>;
