/**
 * Raum-Schild (Stefan, 28.12.2026, 11:30: „QR-Code … die App muss Probleme lösen und vereinfachen"): ein Schild je Raum, das jedem
 * etwas anderes zeigt. Kunden sehen ohne Anmeldung, wann zuletzt gereinigt wurde, und melden etwas mit Foto. Das Team sieht seine
 * Aufgaben in genau diesem Raum. Regeln:
 *  - Der Code sagt nur, um welchen Raum es geht. Er hängt offen an der Tür, also öffnet er nie Namen, Uhrzeiten oder Fotos.
 *  - Sterne (lib/ratings.ts) gibt man einem Raum, nie einer Person. Der Schnitt steht nur bei der Leitung.
 *  - Er startet nie eine Schicht und ist kein Nachweis: man kann ihn abfotografieren.
 *  - Abschalten oder „Neues Schild" macht den alten Code sofort ungültig.
 */
import { randomInt } from "crypto";
import { companyById } from "./company";
import { berlinDateStr } from "./planist";
import { deleteJson, getJson, putJson, updateJson } from "./store";
import type { Room, RoomSheet } from "./rooms-data";
import type { Company, Complaint } from "./types";
import { complaintPath } from "./complaints";

export type Sign = { code: string; companyId: string; siteId: string; roomId: string; createdAt: string };
export const SIGN_KINDS = ["sauber", "fehlt", "kaputt", "sonst"] as const;
export type SignKind = (typeof SIGN_KINDS)[number];
/** So steht es bei der Leitung. Die Seite selbst spricht die Sprache dessen, der scannt. */
export const KIND_LABEL: Record<SignKind, string> = { sauber: "Nicht sauber", fehlt: "Seife oder Papier fehlt", kaputt: "Etwas ist kaputt", sonst: "Etwas anderes" };

const index = (code: string) => `tmax/schild/${code}.json`;
const ticketPath = (t: string) => `tmax/schild-meldung/${t}.json`;
const roomsPath = (companyId: string, siteId: string) => `tmax/rooms/${companyId}/${siteId}.json`;
/** Ohne 0, 1, I, L, O, U: lässt sich zur Not abtippen. */
const SIGNS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const random = (n: number) => Array.from({ length: n }, () => SIGNS[randomInt(SIGNS.length)]).join("");
export const cleanSign = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 20);
/** Steht gedruckt an der Tür: die Adresse, die selbst antwortet (seit 28.12.2026), ohne Umweg über stundello.de. Alte Schilder laufen über die Weiterleitung weiter. */
export const signUrl = (code: string) => `https://stundello.com/r/${code}`;

/** Schilder für alle Räume eines Objekts: fehlende bekommen einen Code, vorhandene bleiben gültig. */
export async function signsOn(companyId: string, site: { id: string; name: string }): Promise<RoomSheet | null> {
  const made: Sign[] = [];
  const next = await updateJson<RoomSheet>(roomsPath(companyId, site.id), (cur) => {
    if (!cur?.rooms.length) return undefined;
    made.length = 0;
    const rooms = cur.rooms.map((r) => {
      if (r.sign) return r;
      const code = random(10);
      made.push({ code, companyId, siteId: site.id, roomId: r.id, createdAt: new Date().toISOString() });
      return { ...r, sign: code };
    });
    return { ...cur, siteName: site.name, rooms, signs: { show: cur.signs?.show ?? true } };
  });
  await Promise.all(made.map((s) => putJson(index(s.code), s)));
  return next;
}

/** Ein Schild ist weg oder beschmiert: neuer Code für diesen Raum. Ohne Raum: alle Schilder aus. */
export async function signsReset(companyId: string, siteId: string, roomId?: string): Promise<RoomSheet | null> {
  const old: string[] = [], made: Sign[] = [];
  const next = await updateJson<RoomSheet>(roomsPath(companyId, siteId), (cur) => {
    if (!cur) return undefined;
    old.length = 0; made.length = 0;
    const rooms = cur.rooms.map((r): Room => {
      if (!r.sign || (roomId && r.id !== roomId)) return r;
      old.push(r.sign);
      if (!roomId) { const { sign: _weg, ...rest } = r; return rest; }
      const code = random(10);
      made.push({ code, companyId, siteId, roomId: r.id, createdAt: new Date().toISOString() });
      return { ...r, sign: code };
    });
    const { signs, ...rest } = cur;
    return roomId ? { ...cur, rooms } : { ...rest, rooms };
  });
  await Promise.all([...made.map((s) => putJson(index(s.code), s)), ...old.map((c) => deleteJson(index(c)).catch(() => undefined))]);
  return next;
}

export const signsShow = (companyId: string, siteId: string, show: boolean) =>
  updateJson<RoomSheet>(roomsPath(companyId, siteId), (cur) => (cur?.signs ? { ...cur, signs: { show } } : undefined));

export type SignHit = { sign: Sign; company: Company; sheet: RoomSheet; room: Room; at: number };
/** Gilt nur, solange der Raum da ist und genau diesen Code trägt. */
export async function openSign(codeIn: unknown): Promise<SignHit | null> {
  const code = cleanSign(codeIn);
  if (code.length !== 10) return null;
  const sign = await getJson<Sign>(index(code));
  if (!sign) return null;
  const [company, sheet] = await Promise.all([companyById(sign.companyId), getJson<RoomSheet>(roomsPath(sign.companyId, sign.siteId))]);
  const at = sheet?.rooms.findIndex((r) => r.id === sign.roomId && r.sign === code) ?? -1;
  return company && sheet && at >= 0 ? { sign, company, sheet, room: sheet.rooms[at], at } : null;
}

/** Was jeder sehen darf: Firma, Objekt, Raum und höchstens der TAG der letzten Reinigung. */
export function publicSign({ company, sheet, room }: SignHit) {
  const last = sheet.signs?.show === false ? undefined : Object.keys(room.done || {}).sort().at(-1);
  const today = berlinDateStr(new Date());
  return {
    company: company.name, site: sheet.siteName, room: room.name,
    last: last ? { day: last, ago: Math.max(0, Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000)) } : null,
  };
}
export type PublicSign = ReturnType<typeof publicSign>;

/** Zettel für die meldende Person: ohne Namen und Adresse, sieht damit später den Stand ihrer Meldung. */
export async function newTicket(companyId: string, complaintId: string): Promise<string> {
  const t = random(20);
  await putJson(ticketPath(t), { companyId, complaintId });
  return t;
}
export async function ticketState(ticket: string, companyId: string): Promise<{ status: Complaint["status"]; day: string } | null> {
  const t = cleanSign(ticket);
  if (t.length !== 20) return null;
  const to = await getJson<{ companyId: string; complaintId: string }>(ticketPath(t));
  if (!to || to.companyId !== companyId) return null;
  const c = await getJson<Complaint>(complaintPath(to.companyId, to.complaintId));
  return c ? { status: c.status, day: berlinDateStr(new Date(c.createdAt)) } : null;
}
