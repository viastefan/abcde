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

/**
 * Ab hier ist es kein Name mehr, sondern ein Hinweis fürs Team (Stefan, 26.12.2026, 12:04: „Praxis Landshut Schlüssel übergeben"
 * stand ganz im Titel). Gesprochen fehlt das Komma, darum trennt das erste Wort, das nach Zugang, Arbeit oder Zeit klingt.
 * Nur ganze Wörter und nie am Anfang: „Schlüsseldienst Huber" und „Hotel Garten" bleiben ein Name.
 */
const NOTE_WORDS = [
  "schlüssel(?:übergabe|kasten|box|code|tresor|nummer|bund)?", "schluessel", "zugang(?:scode)?", "tür(?:code)?", "türcode", "code", "alarm(?:anlage|code)?", "klingeln?", "transponder", "chip(?:karte)?", "hausmeister", "ansprechpartner(?:in)?",
  "achtung", "wichtig", "bitte", "vorsicht", "hinweis", "beachten", "parken", "parkplatz", "hintereingang", "nebeneingang", "seiteneingang", "hund",
  "jede[nrs]?", "täglich", "wöchentlich", "monatlich", "montags?", "dienstags?", "mittwochs?", "donnerstags?", "freitags?", "samstags?", "sonntags?", "morgens", "abends", "nachts", "vormittags", "nachmittags", "ab \\d", "um \\d", "von \\d", "\\d+(?:x| ?mal)", "\\d{1,2}(?::\\d{2})? uhr",
  "putzen", "reinigen", "wischen", "saugen", "fenster", "treppenhaus", "unterhaltsreinigung", "grundreinigung", "glasreinigung", "müll", "boden", "böden",
  "keys?", "please", "access", "alarm code", "klucz(?:e|y)?", "ключ(?:и)?",
].join("|");
const NOTE_AT = new RegExp(`^(.{3,}?\\p{L}.*?)[\\s:–-]+((?:(?:und|mit|der|die|das|den|dem|ein|eine|einen|wir|ich|man|noch|muss|müssen|soll|sollen|braucht?|ist|sind|liegt|gibt es|hat|and|with|the)\\s+)*(?:${NOTE_WORDS})(?=[^\\p{L}\\d]|$).*)$`, "iu");

const NOTE_START = new RegExp(`^(?:der |die |das )?(?:${NOTE_WORDS})(?=[^\\p{L}\\d]|$)`, "iu");

/** Name und Hinweis trennen, wenn beides in einem Stück steht. */
export function splitNote(part: string): { name: string; note: string } {
  const m = NOTE_AT.exec(part);
  return m ? { name: m[1].replace(/[\s,;:–-]+$/, ""), note: m[2].trim() } : { name: part, note: "" };
}
const capital = (t: string) => t.replace(/^(?:und|mit|and|with)\s+/i, "").replace(/^./u, (c) => c.toUpperCase());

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
      // „… Hauptstr. 5 Schlüssel im Kasten": was nach der Adresse kommt, ist der Hinweis.
      const line = splitNote(cut ? cut[2] : part);
      if (cut) name = cut[1];
      address.push(line.name);
      if (line.note) note.push(capital(line.note));
    } else if (!name) {
      const s = splitNote(part);
      name = s.name;
      if (s.note) note.push(capital(s.note));
    } else note.push(part);
  }
  // Nur eine Adresse genannt: dann heißt das Objekt so.
  if (!name && address[0]) name = address[0].replace(/\b\d{4,5}\s+/, "");
  // Ort ohne Postleitzahl direkt nach der Straße.
  if (address.length === 1 && note[0] && /^\p{Lu}[\p{L} .-]{2,30}$/u.test(note[0]) && !HINTS.some(([r]) => r.test(note[0])) && !NOTE_START.test(note[0])) address.push(note.shift()!);
  const services = [...new Set(HINTS.filter(([r]) => r.test(text)).map(([, id]) => id))];
  if (/praxis|arzt|klinik|zahnarzt/i.test(name)) services.push("praxis");
  return {
    name: name.replace(/^(das|die|der)\s+/i, "").slice(0, 80),
    address: address.join(", ").slice(0, 200),
    note: note.join(", ").slice(0, 400),
    services: services.filter((s) => SERVICES.some((x) => x.id === s)).slice(0, 4),
  };
}

/** Krankheit, Unfall und Lohn aus einem Dokument gehen nie an ein Sprachmodell; dann lesen nur die festen Regeln. */
export const PRIVATE_DOC = /arbeitsvertrag|anstellungsvertrag|minijob|stundenlohn|bruttolohn|nettolohn|gehalt|lohnabrechnung|arbeitsunfähig|krankmeldung|krankenkasse|unfallanzeige|sozialversicherung/i;

/** Dasselbe für den getippten Satz. „Klinik", „Arztpraxis" und „Krankenhaus" sind Objekte und kein Gesundheitsthema. */
export const PRIVATE_TEXT = /krank(?!enh)|unfall|verletz|schwanger|arbeitsunfähig|stundenlohn/i;

const SITE_LABEL = /^\s*(?:reinigungsobjekt|objekt(?:anschrift|adresse|name|bezeichnung)?|einsatzort|leistungsort|ausführungsort|liegenschaft|anschrift des objekts)\b\s*[:.–-]?\s*(.*)$/i;
const CUSTOMER_LABEL = /^\s*(?:auftraggeber(?:in)?|kundin|kunde|besteller)\b\s*[:.–-]?\s*(.*)$/i;
const ZIP_LINE = /\b(\d{4,5}\s+\p{Lu}[\p{L}.\-/ ]{1,40})/u;

/**
 * Objekt aus dem Text einer Datei (Vertrag, Angebot, Leistungsverzeichnis; Stefan, 28.12.2026, 23:36: „Nello liest Angaben aus PDFs").
 * Gelesen wird nur, was unter „Objekt", „Einsatzort" oder „Auftraggeber" steht. Ohne so eine Stelle bleibt es leer, statt die Anschrift
 * der eigenen Firma zu nehmen.
 */
export function draftFromDocument(raw: string): SiteDraft | null {
  const lines = raw.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const read = (label: RegExp): SiteDraft | null => {
    for (let i = 0; i < lines.length; i++) {
      const m = label.exec(lines[i]);
      if (!m) continue;
      const near = [m[1], ...lines.slice(i + 1, i + 5)].map((l) => l.trim()).filter(Boolean);
      const parts: string[] = [];
      for (const line of near) {
        // Die nächste Überschrift gehört nicht mehr dazu.
        if (line !== m[1] && /^\s*(?:§|\d+\.\s|[\p{L} ]{3,30}:)/u.test(line) && !SITE_LABEL.test(line)) break;
        parts.push(...(SITE_LABEL.exec(line)?.[1] || line).split(/[,;]/).map((p) => p.trim()).filter(Boolean));
      }
      const street = parts.find((p) => STREET.test(p));
      const zip = parts.map((p) => ZIP_LINE.exec(p)?.[1]?.trim()).find(Boolean);
      const name = parts.find((p) => p !== street && !ZIP_LINE.test(p) && /\p{L}{3}/u.test(p) && p.length <= 60 && !/^(?:der|die|das|ist|sind|wird|und|gemäß|nach|laut)\b/i.test(p));
      if (!street && !zip) continue;
      const address = [street, zip].filter(Boolean).join(", ");
      return { name: (name || street || zip || "").slice(0, 80), address: address.slice(0, 200), note: "", services: [] };
    }
    return null;
  };
  const hit = read(SITE_LABEL) || read(CUSTOMER_LABEL);
  if (!hit) return null;
  return { ...hit, services: HINTS.filter(([re]) => re.test(raw)).map(([, id]) => id).filter((id, i, all) => SERVICES.some((s) => s.id === id) && all.indexOf(id) === i).slice(0, 4) };
}
