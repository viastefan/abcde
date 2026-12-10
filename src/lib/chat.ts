/**
 * Team-Chat (Bündel 3): 1:1-Nachrichten zwischen Mitgliedern derselben
 * Firma. Eine Konversation ist das E-Mail-Paar der Teilnehmer; der
 * convoKey ist die sortierte, URL-sicher kodierte Paar-Kennung, damit
 * beide Richtungen in denselben Ordner schreiben.
 */
import { listJson } from "./store";
import type { ChatMessage } from "./types";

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
