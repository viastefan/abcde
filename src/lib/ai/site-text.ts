/**
 * Objekt aus einem Satz (16.12.2026): „Praxis Dr. Sommer, Hauptstr. 5, 84028
 * Landshut, jede Woche Fenster, Schlüssel im Kasten". Reine Mustererkennung,
 * damit es auch ohne Sprachmodell geht. Was nicht sicher ist, bleibt im Hinweis.
 */
import { SERVICES } from "../onsite-data";

export type SiteDraft = { name: string; address: string; note: string; services: string[] };

const HINTS: [RegExp, string][] = [
  [/fenster|glas/i, "fenster"],
  [/treppenhaus|stiegenhaus/i, "treppenhaus"],
  [/grundreinigung/i, "grund"],
  [/unterhalt|büroreinigung|täglich|regelmäßig/i, "unterhalt"],
  [/teppich|polster/i, "teppich"],
  [/bauend|baureinigung/i, "bau"],
  [/winterdienst|außenanlage/i, "aussen"],
  [/photovoltaik|fassade/i, "fassade"],
  [/sanitär|toilette|\bwc\b/i, "sanitaer"],
  [/küche|gastro/i, "kueche"],
];
const STREET = /(str(\.|aße|asse)?|weg|platz|allee|gasse|ring|damm|ufer|markt|chaussee|promenade)\s*\d+\s*[a-z]?\b/i;
const ZIP = /\b\d{4,5}\s+\p{L}{2,}/u;

export function draftFromText(raw: string): SiteDraft {
  const text = raw
    .replace(/^\s*(bitte\s+)?(leg|lege|erstelle?|mach|neues?|füge?)\b[^\n:]{0,24}?\bobjekt\b\s*[:,]?\s*/i, "")
    // „Kannst du mir ein neues Objekt anlegen", „… für mich": das ist die Bitte, kein Name.
    .replace(/^\s*(?:kannst|könntest|ich|bitte|aven|hey|hi)\b[^\n:]{0,40}?\bobjekte?\b\s*[:,]?\s*/i, "")
    .replace(/^\s*(?:für (?:mich|uns)|bitte)\b[\s,.!:]*/i, "")
    .replace(/(?:^|\s+)(an|hinzu|anlegen|erstellen|hinzufügen|bitte)\s*[.!?]?\s*$/i, "")
    // Gesprochen: „Das Objekt heißt …", „Hauptstraße 5 in Landshut", Sätze statt Kommas.
    .replace(/^\s*(?:(?:ja|also|hallo|hi|aven)[\s,]+)*(?:das\s+(?:neue\s+)?objekt|es)\s+(?:heißt|ist)\s+/i, "")
    .replace(/(\d+\s?[a-z]?)\s+in\s+(?=\d{4,5}\s|\p{Lu})/gu, "$1, ")
    .replace(/(?<!\b(?:Dr|St|Nr|Prof)|[Ss]tr)\.\s+(?=\p{Lu})/gu, ", ")
    .replace(/[.!]\s*$/, "")
    .trim();
  const parts = text.split(/[\n,;]+/).map((p) => p.trim()).filter(Boolean);
  const address: string[] = [];
  const note: string[] = [];
  let name = "";
  for (const part of parts) {
    if (STREET.test(part) || ZIP.test(part)) {
      // „Praxis Sommer in der Hauptstr. 5": Name und Straße in einem Stück.
      const cut = !name && /^(.{3,60}?)\s+(?:in der|in|am|an der|auf der)\s+(.+)$/i.exec(part);
      if (cut) { name = cut[1]; address.push(cut[2]); } else address.push(part);
    } else if (!name) name = part;
    else note.push(part);
  }
  // Nur eine Adresse genannt: dann heißt das Objekt so.
  if (!name && address[0]) name = address[0].replace(/\b\d{4,5}\s+/, "");
  // Ort ohne Postleitzahl direkt nach der Straße.
  if (address.length === 1 && note[0] && /^\p{Lu}[\p{L} .-]{2,30}$/u.test(note[0]) && !HINTS.some(([r]) => r.test(note[0]))) address.push(note.shift()!);
  const services = [...new Set(HINTS.filter(([r]) => r.test(text)).map(([, id]) => id))];
  if (/praxis|arzt|klinik|zahnarzt/i.test(name)) services.push("praxis");
  return {
    name: name.replace(/^(das|die|der)\s+/i, "").slice(0, 80),
    address: address.join(", ").slice(0, 200),
    note: note.join(", ").slice(0, 400),
    services: services.filter((s) => SERVICES.some((x) => x.id === s)).slice(0, 4),
  };
}
