/**
 * Ansage aus einem Satz (Stefan, 26.12.2026, 13:31: „mit Nello auch möglich machen"): „Schreib allen in der Praxis, dass morgen
 * später geöffnet wird, wichtig" → Text, Empfänger, Wichtig, Frage, Zeitpunkt. Feste Regeln, damit es immer geht; ist ein
 * Sprachmodell da, formuliert es nur schöner (api/ai/announce). Verschickt wird hier nichts.
 */
import type { Lang } from "./i18n/core";
import { dayIn, timesIn } from "./nello-form";

export type AnnounceDraft = { title: string; body: string; sites: string[]; people: string[]; important: boolean; options: string[]; publishDay?: string; publishTime?: string; until?: string };
type Ctx = { sites: string[]; people: string[]; lang: Lang; now?: Date };

const OPTIONS: Record<Lang, { yes: string[]; can: string[] }> = {
  de: { yes: ["Ja", "Nein"], can: ["Ich kann", "Ich kann nicht"] }, en: { yes: ["Yes", "No"], can: ["I can", "I can't"] },
  pl: { yes: ["Tak", "Nie"], can: ["Mogę", "Nie mogę"] }, ru: { yes: ["Да", "Нет"], can: ["Могу", "Не могу"] },
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/\s+([,.!?])/g, "$1").replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, "");
const cap = (s: string) => s.replace(/^./u, (c) => c.toUpperCase());

/** Krankheit und Unfall gehen nie an ein Sprachmodell (feste Regel). */
export const HEALTH = /krank|\bau\b|unfall|verletz|arzt|klinik|schwanger|corona|sick|\bill\b|injur|accident|chor[yaoe]|wypadek|болен|болеет|больни|травм/i;

export function draftAnnouncement(raw: string, c: Ctx): AnnounceDraft {
  const now = c.now || new Date(), o = OPTIONS[c.lang] || OPTIONS.de;
  let t = tidy(raw.replace(/ [–—] /g, ", "));
  const out: AnnounceDraft = { title: "", body: "", sites: [], people: [], important: false, options: [] };

  // „wichtig" als Angabe, nicht als Teil des Satzes („ein wichtiger Termin" bleibt stehen).
  const flag = /(?:^|[,.;]\s*)(?:(?:das|es) ist\s+)?(?:sehr |ganz )?(?:wichtig|dringend|important|urgent|ważne|pilne|важно|срочно)(?=\s*(?:[:,.!]|$))[:,.!]?/iu;
  if (flag.test(t)) { out.important = true; t = tidy(t.replace(flag, (m) => (/[.!]$/.test(m) ? ". " : " ")).replace(/([.!?])\s*\./g, "$1")); }

  // „Schick es morgen um 7 raus"
  const late = /(?:^|[,.;]\s*|\s+und\s+)(?:(?:bitte\s+)?(?:schick|send|verschick)\w*\s+(?:es|sie|das|die ansage)?\s*([^,.;]{3,40}?)(?:\s+(?:raus|ab|los))?|([^,.;]{3,40}?)\s+(?:rausschicken|verschicken|senden|abschicken))\s*(?=[,.;!]|$)/iu.exec(t);
  const lateText = late ? late[1] || late[2] || "" : "";
  const lateDay = lateText ? dayIn(lateText, now, false) : undefined, lateTime = lateText ? timesIn(lateText).start : undefined;
  if (late && (lateDay || lateTime)) {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(now);
    out.publishDay = lateDay || today;
    out.publishTime = lateTime || "07:00";
    t = tidy(t.replace(late[0], " "));
  }
  // „gilt bis Freitag"
  const valid = /(?:^|[,.;]\s*|\s+und\s+)(?:(?:das|es|sie)\s+)?(?:gilt|gültig)\s+(?:nur\s+)?bis\s+([^,.;]{2,30})/iu.exec(t);
  const until = valid ? dayIn(`bis ${valid[1]}`, now, false) : undefined;
  if (valid && until) { out.until = until; t = tidy(t.replace(valid[0], " ")); }

  // Kopf: „Schreib eine Ansage an Kerstin und Marco, dass …", „Sag allen in der Praxis: …", „Frag alle, wer …"
  const head = /^(?:(?:bitte|nello|hey|kannst du|könntest du)[\s,]+)*(?:(?:neue\s+)?ansage|(?:schreib|sag|mach|erstell|schick|send|teil|informier|frag|gib)\w*(?=\s)|tell|ask|write|announce|napisz|powiedz|zapytaj|напиши|скажи|спроси)([^:]{0,140}?)(?:\s*:\s*|[\s,]+(?=(?:dass|das[sß]|ob|wer|that|if|who|whether|że|czy|kto|что|кто)\s))/iu.exec(t);
  let ask = false;
  if (head) {
    const where = head[1].toLowerCase();
    ask = /^(?:(?:bitte|nello|hey)[\s,]+)*(?:frag|ask|zapytaj|спроси)/i.test(t);
    out.sites = c.sites.filter((s) => where.includes(s.toLowerCase()) || s.toLowerCase().split(/[\s,.-]+/).some((x) => x.length >= 5 && new RegExp(`(^|[^\\p{L}])${esc(x)}([^\\p{L}]|$)`, "u").test(where) && c.sites.filter((y) => y.toLowerCase().includes(x)).length === 1));
    if (!out.sites.length) out.people = c.people.filter((p) => { const f = p.split(" ")[0]?.toLowerCase(); return f && f.length > 2 && new RegExp(`(^|[^\\p{L}])${esc(f)}([^\\p{L}]|$)`, "u").test(where); });
    t = tidy(t.slice(head[0].length));
  }

  const who = /^wer\s+(.+?)\s+(kann|will|möchte|hat|braucht|kommt|übernimmt|arbeitet)[.!?]*$/iu.exec(t);
  if (who) t = `Wer ${who[2].toLowerCase()} ${who[1]}?`;
  else if (/^dass\s/i.test(t)) t = `Kurze Info, ${t.replace(/^dass/i, "dass")}`;
  else if (/^(ob)\s/i.test(t)) { ask = true; t = `Bitte sagt kurz Bescheid, ${t.replace(/^ob/i, "ob")}`; }
  t = t.replace(/^(?:that|że|что)\s+/iu, "");
  if (/^(wer kann|who can|kto może|кто может)/iu.test(t)) out.options = o.can;
  else if (ask || /\?\s*$/.test(t)) out.options = /^(wann|wo|wie|was|welche|warum|when|where|what|how|kiedy|gdzie|co|когда|где|что|как)\b/iu.test(t) ? [] : o.yes;
  out.body = t ? cap(/[.!?]$/.test(t) ? t : `${t}.`) : "";
  return out;
}
