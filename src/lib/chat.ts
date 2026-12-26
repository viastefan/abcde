/**
 * Team-Chat (Bündel 3): 1:1-Nachrichten zwischen Mitgliedern derselben
 * Firma. Eine Konversation ist das E-Mail-Paar der Teilnehmer; der
 * convoKey ist die sortierte, URL-sicher kodierte Paar-Kennung, damit
 * beide Richtungen in denselben Ordner schreiben.
 */
import { getJson, listJson, updateJson } from "./store";
import { listEntries } from "./planning";
import { shiftsAt } from "./workdata";
import type { ChatMessage, Company, StoredUser } from "./types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

/** Stabile Konversations-Kennung für ein E-Mail-Paar (reihenfolge-unabhängig). */
export function convoKey(a: string, b: string): string {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()].sort();
  return `${enc(x)}__${enc(y)}`;
}

export const chatPath = (companyId: string, key: string, id: string) =>
  `tmax/chat/${companyId}/${key}/${id}.json`;
export const chatConvoPrefix = (companyId: string, key: string) =>
  `tmax/chat/${companyId}/${key}/`;
export const chatCompanyPrefix = (companyId: string) => `tmax/chat/${companyId}/`;

/** Alle Nachrichten einer Konversation, älteste zuerst. */
export async function listConversation(companyId: string, key: string): Promise<ChatMessage[]> {
  const all = await listJson<ChatMessage>(chatConvoPrefix(companyId, key));
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Alle Nachrichten einer Firma (für die Konversations-Übersicht). */
export async function listCompanyMessages(companyId: string): Promise<ChatMessage[]> {
  const all = await listJson<ChatMessage>(chatCompanyPrefix(companyId));
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/* ── Gruppen (Stefan, 15.12.2026): Team und je Objekt alle, die dort mitwirken ── */

/** Gruppen stehen in derselben Liste wie Personen; die „Adresse" ist room:… */
export const ROOM = "room:";
export const roomKey = (room: string) => `~${enc(room.slice(ROOM.length))}`;
const readPath = (companyId: string, email: string) => `tmax/chatread/${companyId}/${enc(email)}.json`;

export type ChatRoom = { id: string; name: string; site?: string; members: string[] };

const crewCache = new Map<string, { at: number; crew: Map<string, Set<string>> }>();

/** Wer wirkt an welchem Objekt mit: eingeteilt (45 Tage zurück bis Zukunft) oder dort gearbeitet. */
async function crewOf(company: Company, emails: string[]): Promise<Map<string, Set<string>>> {
  const hit = crewCache.get(company.id);
  if (hit && Date.now() - hit.at < 120_000) return hit.crew;
  const since = new Date(Date.now() - 45 * 86_400_000).toISOString();
  const crew = new Map<string, Set<string>>();
  const add = (site: string | undefined, email: string) => {
    const k = (site || "").trim().toLowerCase();
    if (!k) return;
    if (!crew.has(k)) crew.set(k, new Set());
    crew.get(k)!.add(email);
  };
  await Promise.all(
    emails.map(async (email) => {
      const [plan, shifts] = await Promise.all([listEntries(email).catch(() => []), shiftsAt(company.id, email).catch(() => [])]);
      for (const e of plan) if (e.date >= since.slice(0, 10)) add(e.label || e.title, email);
      for (const s of shifts) if (s.startAt >= since) add(s.label, email);
    }),
  );
  crewCache.set(company.id, { at: Date.now(), crew });
  return crew;
}

/** Gruppen, in denen die Person ist. Die Leitung ist in jeder Objekt-Gruppe dabei. */
export async function roomsFor(company: Company, me: StoredUser, emails: string[], isLead: (email: string) => boolean): Promise<ChatRoom[]> {
  const mine = me.email.toLowerCase();
  const rooms: ChatRoom[] = [{ id: `${ROOM}team`, name: company.roomNames?.[`${ROOM}team`] || company.name, members: emails }];
  const crew = await crewOf(company, emails);
  for (const s of company.sites || []) {
    const there = crew.get(s.name.trim().toLowerCase()) || new Set<string>();
    const members = emails.filter((e) => there.has(e) || isLead(e));
    if (members.length > 1 && members.includes(mine)) rooms.push({ id: `${ROOM}${s.id}`, name: company.roomNames?.[`${ROOM}${s.id}`] || s.name, site: s.name, members });
  }
  return rooms;
}

export async function roomReads(companyId: string, email: string): Promise<Record<string, string>> {
  return (await getJson<Record<string, string>>(readPath(companyId, email)).catch(() => null)) || {};
}
export async function markRoomRead(companyId: string, email: string, room: string): Promise<void> {
  await updateJson<Record<string, string>>(readPath(companyId, email), (cur) => ({ ...(cur || {}), [room]: new Date().toISOString() }));
}
