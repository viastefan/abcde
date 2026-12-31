/**
 * Aus einem Satz eine Aufgabe lesen, mit festen Regeln und ohne Sprachmodell (`api/ai/task`, Prüfung `scripts/aufgabe-satz-check.ts`).
 * Tag, Objekt und Vorname kommen aus den Listen der App, die Dringlichkeit aus wenigen klaren Wörtern (D6, 29.12.2026, 22:17).
 */
import { HEALTH } from "./ansage-draft";

export type TaskDraft = { titles: string[]; day: "heute" | "morgen" | "übermorgen" | ""; days: number; site: string; who: string[]; urgent: boolean };

const safe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Ganzes Wort, auch mit Umlaut am Anfang („übermorgen", „Özlem"): `\b` kennt die nicht. */
const word = (s: string, flags = "giu") => new RegExp(`(?<!\\p{L})(?:${s})(?!\\p{L})`, flags);

const URGENT = "(?:(?:sehr|ganz|super|echt) )?(?:dringend|dringende|dringendes|eilig|eilt|sofort|unbedingt|wichtig|wichtige|wichtiges|so schnell wie möglich|urgent|asap|pilne|pilnie|срочно|важно)";
const CALM = "(?:nicht|kein|keine|not|nie|не) (?:(?:so|sehr|ganz) )?(?:dringend|dringende|eilig|wichtig|urgent|pilne|срочно|важно)|eilt (?:nicht|auch nicht)";

export const urgentIn = (text: string) => !word(CALM, "iu").test(text) && word(URGENT, "iu").test(text);

export function dayOf(text: string): TaskDraft["day"] {
  if (word("übermorgen", "iu").test(text)) return "übermorgen";
  if (word("morgen", "iu").test(text)) return "morgen";
  if (word("heute", "iu").test(text)) return "heute";
  return "";
}

/** Geht es um Krankheit oder Unfall, bleibt der Satz bei uns. Namen der Objekte zählen nicht („Arztpraxis Sommer"). */
export function healthIn(text: string, sites: string[]): boolean {
  let t = text;
  for (const s of sites) if (s) t = t.replace(new RegExp(safe(s), "giu"), " ");
  return HEALTH.test(t);
}

export function taskByRules(text: string, sites: string[], people: string[]): TaskDraft {
  const lower = text.toLowerCase();
  const site = sites.filter((s) => s && lower.includes(s.toLowerCase())).sort((a, b) => b.length - a.length)[0] || "";
  const who = people.filter((p) => {
    const first = p.split(" ")[0];
    return first && first.length > 2 && word(safe(first), "iu").test(text);
  });
  const days = word("jeden tag|täglich|die ganze woche|eine woche", "iu").test(text) ? 5 : 1;
  let title = text
    .replace(word("bitte|aven|nello|neue aufgabe|aufgabe|leg(?:e)? (?:mir )?(?:eine )?(?:neue )?(?:aufgabe )?an|für"), " ")
    .replace(word("heute|übermorgen|morgen|jeden tag|täglich"), " ")
    .replace(word(CALM), " ").replace(word(`(?:es |das |ist |ganz )*(?:${URGENT})`), " ");
  if (site) title = title.replace(new RegExp(`(?:(?<!\\p{L})(?:in|im|am|an|bei|beim)(?: der| dem| den)? )?${safe(site)}`, "giu"), " ");
  for (const p of who) title = title.replace(word(safe(p.split(" ")[0])), " ");
  title = title.replace(/\s+/g, " ").replace(/(?:\s*,)+/g, ",").replace(/^[\s,.:!-]+|[\s,.:!-]+$/g, "");
  const titles = title ? [title.charAt(0).toUpperCase() + title.slice(1)] : [];
  return { titles, day: dayOf(text), days, site, who, urgent: urgentIn(text) };
}
