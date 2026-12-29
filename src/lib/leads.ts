/**
 * Website-Leads (Chat auf der öffentlichen Website — Stefan, 11.12.2026,
 * Vorbild: der forma-si-Chat). Wer lieber schreibt statt sich direkt zu
 * registrieren, lässt im geführten Chat Anliegen, Name und Kontakt da.
 * Gespeichert wird der Lead als Datensatz in der Speicher-Schicht
 * (tmax/leads/<id>.json) — demselben Weg, über den auch Konten und
 * Beitritte laufen. Als Quelle trägt jeder Lead fest den Vermerk
 * „website-chat" (channel) plus die bereinigte Besucher-Herkunft
 * (lib/source.ts, sanitizeSource) und die Seite, auf der er abgegeben
 * wurde. Ehrlich: Es gibt keine Live-KI und keine Sofort-Antwort — der
 * Abschluss sagt nur zu, dass wir uns melden.
 */
import { randomUUID } from "crypto";
import { listJson, putJson, updateJson } from "./store";
import { sanitizeSource } from "./source";
import type { Source } from "./types";

/** Die drei Anliegen des geführten Chats (IDs fest, Anzeige im Client). */
export const WEBSITE_CHAT_TOPICS = {
  "app-testen": "App testen",
  frage: "Frage zur App",
  "team-firma": "Team & Firma",
  erstgespraech: "Erstgespräch buchen",
  "wechsel-check": "Wechsel-Check",
  support: "Hilfe mit der App",
} as const;

export type WebsiteChatTopic = keyof typeof WEBSITE_CHAT_TOPICS;

export function isWebsiteChatTopic(value: unknown): value is WebsiteChatTopic {
  return typeof value === "string" && value in WEBSITE_CHAT_TOPICS;
}

export type WebsiteLead = {
  id: string;
  /** Quellen-Vermerk: Jeder Lead aus dem Website-Chat trägt ihn fest. */
  channel: "website-chat";
  topic: WebsiteChatTopic;
  topicLabel: string;
  name: string;
  contact: string;
  contactKind: "email" | "phone";
  /** Seite der Website, auf der der Lead abgegeben wurde (Pfad). */
  page: string;
  /** Bereinigte Besucher-Herkunft (Lead-Messung, darf fehlen). */
  source?: Source;
  /** Gesprächs-Buchung (14.12.2026): Wunschtermin (ISO, Europe/Berlin
   *  gewählt), Teamgröße, Anliegen und Firma — alles optional. */
  booking?: { slot?: string; team?: string; needs?: string[]; company?: string; note?: string };
  /** Sprache der Website beim Absenden. */
  lang?: string;
  createdAt: string;
  /** Antwort des Teams aus /anfragen und wann die Anfrage abgehakt wurde. */
  answer?: { text: string; at: string };
  /** Alle Antworten, älteste zuerst (seit 28.12.2026, davor gab es nur die letzte in `answer`). */
  answers?: { text: string; at: string }[];
  doneAt?: string;
};

const leadPath = (id: string) => `tmax/leads/${id}.json`;
export const LEADS_PREFIX = "tmax/leads/";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Kontakt-Angabe einordnen: gültige E-Mail ODER eine Rufnummer mit
 * mindestens 6 Ziffern. Sonst null — der Chat bittet dann ehrlich um
 * eine gültige Angabe, statt einen unbrauchbaren Lead zu speichern.
 */
export function classifyContact(raw: unknown): { contact: string; kind: "email" | "phone" } | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (value.length <= 254 && EMAIL_RE.test(value)) {
    return { contact: value.toLowerCase(), kind: "email" };
  }
  const digits = value.replace(/\D/g, "");
  if (/^\+?[0-9][0-9\s/-]{4,}$/.test(value) && digits.length >= 6 && digits.length <= 15) {
    return { contact: value, kind: "phone" };
  }
  return null;
}

/** Lead speichern. Eingaben sind hier bereits bereinigt/validiert. */
export async function saveWebsiteLead(input: {
  topic: WebsiteChatTopic;
  name: string;
  contact: string;
  contactKind: "email" | "phone";
  page: unknown;
  source: unknown;
  booking?: unknown;
  lang?: string;
}): Promise<WebsiteLead> {
  const lead: WebsiteLead = {
    id: randomUUID(),
    channel: "website-chat",
    topic: input.topic,
    topicLabel: WEBSITE_CHAT_TOPICS[input.topic],
    name: input.name,
    contact: input.contact,
    contactKind: input.contactKind,
    page:
      typeof input.page === "string"
        ? input.page.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 200)
        : "",
    source: sanitizeSource(input.source),
    ...(cleanBooking(input.booking) ? { booking: cleanBooking(input.booking) } : {}),
    ...(input.lang ? { lang: input.lang } : {}),
    createdAt: new Date().toISOString(),
  };
  await putJson(leadPath(lead.id), lead);
  return lead;
}

const TEAM_SIZES = ["1-5", "6-20", "21-50", "50+"];
const NEEDS = ["planung", "zeiten", "kontrollen", "lohn", "wechsel", "ki"];
const clean = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, n) : "");

/** Buchungsangaben streng bereinigen: nur bekannte Werte, Termin nur in
 *  der Zukunft (höchstens 60 Tage), Firma als kurzer Freitext. */
export function cleanBooking(raw: unknown): WebsiteLead["booking"] | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const b = raw as Record<string, unknown>;
  const out: NonNullable<WebsiteLead["booking"]> = {};
  if (typeof b.slot === "string") {
    const t = Date.parse(b.slot);
    if (Number.isFinite(t) && t > Date.now() && t < Date.now() + 60 * 864e5) out.slot = new Date(t).toISOString();
  }
  if (typeof b.team === "string" && TEAM_SIZES.includes(b.team)) out.team = b.team;
  if (Array.isArray(b.needs)) {
    const needs = b.needs.filter((x): x is string => typeof x === "string" && NEEDS.includes(x)).slice(0, NEEDS.length);
    if (needs.length) out.needs = needs;
  }
  const company = clean(b.company, 80);
  if (company) out.company = company;
  // Nachricht aus dem Kontaktformular (19.12.2026): kurzer Freitext, bereinigt.
  const note = typeof b.note === "string" ? b.note.replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, "").trim().slice(0, 1200) : "";
  if (note) out.note = note;
  return Object.keys(out).length ? out : undefined;
}

/** Alle Website-Leads, neueste zuerst (Admin-/Auswertungs-Grundlage). */
export async function listWebsiteLeads(limit = 200): Promise<WebsiteLead[]> {
  const all = await listJson<WebsiteLead>(LEADS_PREFIX);
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}

export async function answerLead(id: string, text: string): Promise<void> {
  const at = new Date().toISOString();
  await updateJson<WebsiteLead>(leadPath(id), (cur) => (cur ? { ...cur, answer: { text, at }, answers: [...(cur.answers || (cur.answer ? [cur.answer] : [])), { text, at }], doneAt: undefined } : undefined));
}

export async function setLeadDone(id: string, done: boolean): Promise<boolean> {
  return Boolean(await updateJson<WebsiteLead>(leadPath(id), (cur) => (cur ? { ...cur, doneAt: done ? new Date().toISOString() : undefined } : undefined)));
}
