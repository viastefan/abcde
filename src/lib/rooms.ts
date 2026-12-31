import { randomUUID } from "crypto";
import { kindOf, starterRooms, type Room, type RoomKind, type RoomSheet, ROOM_KINDS } from "./rooms-data";
import { storePhoto } from "./photos";
import { getJson, putJson, updateJson } from "./store";

const path = (companyId: string, siteId: string) => `tmax/rooms/${companyId}/${siteId}.json`;
const text = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
type Site = { id: string; name: string };

export async function getRooms(company: { id: string; demo?: boolean }, site: Site): Promise<RoomSheet> {
  const cur = await getJson<RoomSheet>(path(company.id, site.id)).catch(() => null);
  if (cur) return { ...cur, siteName: site.name };
  const sheet: RoomSheet = { siteId: site.id, siteName: site.name, rooms: [] };
  if (!company.demo) return sheet;
  const focus = ["Armaturen und Fugen, gestern blieb Kalk", "Griffe und Lichtschalter nicht vergessen"];
  sheet.rooms = starterRooms(site.name).map((name, i) => ({ id: randomUUID(), name, kind: kindOf(name), ...(focus[i] ? { focus: focus[i] } : {}), photos: [], done: {} }));
  await putJson(path(company.id, site.id), sheet);
  return sheet;
}

/** Reihenfolge, Namen und Hinweise. Fotos und Erledigtes bleiben am Raum. */
export async function saveRooms(companyId: string, site: Site, raw: unknown, by: string): Promise<RoomSheet> {
  const list = (Array.isArray(raw) ? raw : []).slice(0, 40) as Record<string, unknown>[];
  const saved = await updateJson<RoomSheet>(path(companyId, site.id), (cur) => {
    const rooms: Room[] = [];
    for (const r of list) {
      const name = text(r?.name, 60);
      if (!name) continue;
      const old = cur?.rooms.find((x) => x.id === r.id);
      const kind = ROOM_KINDS.some((k) => k.id === r.kind) ? (r.kind as RoomKind) : old && old.name === name ? old.kind : kindOf(name);
      const focus = "focus" in r ? text(r.focus, 200) : old?.focus || "";
      rooms.push({ id: old?.id || randomUUID(), name, kind, ...(focus ? { focus } : {}), photos: old?.photos || [], ...(old?.sign ? { sign: old.sign } : {}), ...(old?.note ? { note: old.note } : {}), done: old?.done || {} });
    }
    return { siteId: site.id, siteName: site.name, rooms, ...(cur?.signs ? { signs: cur.signs } : {}), updatedAt: new Date().toISOString(), updatedBy: by };
  });
  return saved!;
}

export async function changeRoom(companyId: string, site: Site, roomId: string, change: (r: Room) => Room): Promise<RoomSheet | null> {
  let hit = false;
  const next = await updateJson<RoomSheet>(path(companyId, site.id), (cur) => {
    if (!cur) return undefined;
    return { ...cur, rooms: cur.rooms.map((r) => (r.id === roomId ? ((hit = true), change(r)) : r)) };
  });
  return hit ? next : null;
}

/** Aus einer Aufgabe heraus abgehakt: ein Eintrag mit Foto oder von jemand anderem bleibt unberührt. */
export const markRoom = (companyId: string, site: Site, roomId: string, day: string, on: boolean, who: { email: string; name: string }) =>
  changeRoom(companyId, site, roomId, (r) => {
    const cur = r.done[day], mail = who.email.toLowerCase();
    if (on) return cur ? r : { ...r, done: trimDone({ ...r.done, [day]: { by: mail, name: who.name, at: new Date().toISOString() } }) };
    if (!cur || cur.photo || cur.by !== mail) return r;
    const done = { ...r.done };
    delete done[day];
    return { ...r, done };
  });

export const roomPhoto = (companyId: string, dataUrl: unknown) => storePhoto(`tmax/room-photos/${companyId}`, dataUrl);
/** Nur die letzten 60 Tage bleiben am Raum, der Rest steht im Protokoll. */
export const trimDone = (done: Room["done"]) => Object.fromEntries(Object.entries(done).sort().slice(-60));
