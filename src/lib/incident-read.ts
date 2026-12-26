/**
 * Unfall mit Nello (Stefan, 26.12.2026, 10:12): Aus dem, was jemand erzählt, werden die Felder der Meldung.
 * Nur feste Regeln auf unserem Server: Angaben zu Verletzungen sind Gesundheitsdaten und gehen darum an kein Sprachmodell.
 * Es wird nichts erfunden. Was nicht gesagt wurde, bleibt leer und kommt als kurze Rückfrage zurück (`missing`).
 */
import type { IncidentCare, IncidentKind, IncidentSeverity } from "./types";

export type IncidentDraft = {
  kind?: IncidentKind; occurredAt?: string; siteName?: string; place?: string; description: string; injury?: string;
  severity?: IncidentSeverity; care?: IncidentCare; careName?: string; unfit?: boolean; witnesses?: string;
};
export type IncidentGap = "site" | "place" | "injury" | "care" | "witnesses";

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,.;:]+|[\s,.;:]+$/g, "");

const BODY = "kopf|stirn|auge|nase|mund|zahn|kiefer|hals|nacken|schulter|oberarm|unterarm|arm|ellenbogen|ellbogen|handgelenk|handfläche|hand|daumen|zeigefinger|mittelfinger|ringfinger|finger|rücken|rippe|rippen|brust|bauch|hüfte|steißbein|oberschenkel|unterschenkel|bein|knie|schienbein|wade|knöchel|sprunggelenk|fuß|ferse|zeh|zehen|haut";
const HURT = "verstaucht|gebrochen|geprellt|geschnitten|aufgeschnitten|verbrannt|verbrüht|verätzt|gequetscht|eingeklemmt|verdreht|gezerrt|gestoßen|angeschlagen|aufgeschlagen|aufgeschürft|geschwollen|umgeknickt|verletzt|wehgetan|blutet|blutig|schmerzen|gestochen";

function when(t: string, now: Date): string | undefined {
  const d = new Date(now);
  let said = false;
  if (/\bvorgestern\b|day before yesterday|przedwczoraj|позавчера/.test(t)) { d.setDate(d.getDate() - 2); said = true; }
  else if (/\bgestern\b|yesterday|wczoraj|вчера/.test(t)) { d.setDate(d.getDate() - 1); said = true; }
  const ago = /vor (?:etwa |ca\.? |ungefähr )?(\d{1,3}|einer|einem|zwei|drei|vier|fünf) (minuten?|stunden?|tag(?:en)?)\b/.exec(t);
  if (ago) {
    const n = ({ einer: 1, einem: 1, zwei: 2, drei: 3, vier: 4, fünf: 5 } as Record<string, number>)[ago[1]] ?? Number(ago[1]);
    d.setTime(d.getTime() - n * (ago[2].startsWith("min") ? 60_000 : ago[2].startsWith("st") ? 3_600_000 : 86_400_000));
    return d.toISOString();
  }
  const c = /(?:um|gegen|kurz (?:vor|nach)|at|o|около|в)\s+(\d{1,2})(?:[:.](\d{2}))?(?:\s*uhr)?(?!\s*(?:minuten|personen|leute))/.exec(t) || /\b(\d{1,2})(?:[:.](\d{2}))?\s*uhr\b/.exec(t);
  if (c && Number(c[1]) < 24 && Number(c[2] || 0) < 60) {
    // Uhrzeit in deutscher Zeit, der Server rechnet in UTC.
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d);
    const utc = Date.parse(`${day}T${c[1].padStart(2, "0")}:${c[2] || "00"}:00Z`);
    const off = (at: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(at).map((x) => [x.type, Number(x.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(at / 60_000) * 60_000; };
    const at = utc - off(utc);
    // „Um 22 Uhr" am Vormittag gesagt meint gestern Abend.
    return new Date(at > now.getTime() ? (said ? now.getTime() : at - 86_400_000) : at).toISOString();
  }
  return said ? d.toISOString() : undefined;
}

export function readIncident(raw: string, sites: string[], now = new Date()): { draft: IncidentDraft; missing: IncidentGap[] } {
  const text = raw.replace(/\s+/g, " ").trim();
  const t = text.toLowerCase();
  const draft: IncidentDraft = { description: cap(text) };

  if (/beinahe|fast\b.*(gestürzt|gefallen|passiert|ausgerutscht|getroffen|hingefallen)|gerade noch|nichts passiert|zum glück nicht|near miss|almost|nearly|prawie|o mało|чуть не|едва не/.test(t)) draft.kind = "beinahe";
  else if (/auf dem (weg|heimweg|arbeitsweg)|heimweg|zur arbeit|nach hause gefahren|mit dem (rad|fahrrad|auto|bus) (zu|auf|nach)|on (my|the) way (to|home)|w drodze|по дороге/.test(t)) draft.kind = "wegeunfall";
  else draft.kind = "unfall";

  draft.occurredAt = when(t, now);
  // Objekt: ganzer Name, sonst ein eindeutiges Wort daraus („Kita", „Praxis").
  const full = [...sites].sort((a, b) => b.length - a.length).find((s) => t.includes(s.toLowerCase()));
  const byWord = sites.filter((s) => s.toLowerCase().split(/[\s,.-]+/).some((w) => w.length >= 4 && new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "u").test(t)));
  draft.siteName = full || (byWord.length === 1 ? byWord[0] : undefined);

  const place = /(?:^|[\s,])((?:auf|an|in|im|am|vor|hinter|unter|neben|bei)\s+(?:der|dem|den|einer|einem)?\s*(?:[a-zäöüß]+(?:en|em)\s+)?(?:treppe(?:nhaus|nabsatz)?|stiege|leiter|flur|gang|küche|teeküche|bad|badezimmer|toilette|wc|sanitärraum|keller|garage|parkplatz|einfahrt|eingang|hof|straße|kreuzung|gehweg|dusche|umkleide|büro|konferenzraum|wartezimmer|empfang|behandlungsraum|lager|abstellraum|putzraum|aufzug|fahrstuhl|dach|balkon|terrasse|gruppenraum|turnhalle)(?:\s+(?:im|in der|vom|zum|zur|\d{1,2}\.?)\s*[\p{L}\d.]+(?:\s+(?:stock|og|ug|etage))?)?)/iu.exec(text);
  if (place) draft.place = cap(tidy(place[1]));

  if (draft.kind !== "beinahe") {
    const near = new RegExp(`((?:(?:linke[rnsm]?|rechte[rnsm]?|beide)\\s+)?(?:${BODY})(?:\\s+(?:leicht|stark|schwer|etwas|ziemlich))?\\s+(?:ist\\s+)?(?:${HURT}))`, "iu").exec(text)
      || new RegExp(`((?:schnittwunde|platzwunde|prellung|verstauchung|verbrennung|verätzung|bruch|schürfwunde|gehirnerschütterung|zerrung|stichverletzung|nadelstich)(?:\\s+(?:an|am|in|im)\\s+(?:der|dem|den)?\\s*(?:linken|rechten)?\\s*(?:${BODY}))?)`, "iu").exec(text)
      || new RegExp(`((?:linke[rnsm]?|rechte[rnsm]?)\\s+(?:${BODY}))`, "iu").exec(text)
      || (/nadel\b.*gestochen|gestochen.*nadel|(spritze|kanüle)\b.*(gestochen|verletzt)/.test(t) ? (["", "Nadelstich"] as unknown as RegExpExecArray) : null)
      || /((?:left|right)?\s*(?:hand|wrist|ankle|foot|knee|back|head|finger|arm|leg|shoulder)\s+(?:is\s+)?(?:sprained|broken|cut|burnt|bruised|hurt|bleeding|swollen))/i.exec(text);
    if (near) draft.injury = cap(tidy(near[1]));
    if (/krankenhaus|klinik|notaufnahme|rettungswagen|krankenwagen|notarzt|hospital|ambulance|szpital|karetk|больниц|скор(ая|ую)/.test(t)) draft.care = "krankenhaus";
    else if (/\b(beim|zum|zur|vom)\s+(d-)?(durchgangs)?(arzt|ärztin|hausarzt|doktor)|arztpraxis|\bdoctor\b|lekarz|врач/.test(t)) draft.care = "arzt";
    else if (/pflaster|verband|verbunden|gekühlt|kühlpack|erste hilfe|ersthelfer|desinfiziert|first aid|bandage|plaster|opatrun|пластыр|перевяз/.test(t)) draft.care = "erstehilfe";
    else if (/keine? (arzt|versorgung|behandlung)|nicht (zum|beim) arzt|brauche nichts/.test(t)) draft.care = "keine";
    const doc = /([Dd]r\.?\s+[A-ZÄÖÜ][\p{L}-]+|(?:klinikum|krankenhaus|klinik)\s+[A-ZÄÖÜ][\p{L}-]+)/u.exec(sites.reduce((x, s) => x.split(s).join(" "), text));
    if (doc && (draft.care === "arzt" || draft.care === "krankenhaus")) draft.careName = cap(doc[1]);
    if (/gebrochen|bewusstlos|ohnmächtig|stark geblutet|viel blut|operiert|rettungswagen|notarzt|schwer verletzt|unconscious|broken|złaman|перелом/.test(t)) draft.severity = "schwer";
    else if (/verstaucht|geschwollen|kann nicht (auftreten|greifen|laufen|gehen)|genäht|platzwunde|starke schmerzen|sprained|swollen|stitches/.test(t) || draft.care === "krankenhaus") draft.severity = "mittel";
    else if (draft.injury || draft.care) draft.severity = "leicht";
    if (/krankgeschrieben|krankschreibung|arbeitsunfähig|kann (heute |morgen )?nicht (mehr )?(weiter)?arbeiten|signed off|unfit for work|zwolnieni|больничн/.test(t)) draft.unfit = true;
  }
  const seen = /([A-ZÄÖÜ][\p{L}-]+(?:\s+[A-ZÄÖÜ][\p{L}-]+)?(?:\s+und\s+[A-ZÄÖÜ][\p{L}-]+)?)\s+(?:war(?:en)?\s+dabei|hat(?:te)?\s+es\s+gesehen|haben\s+es\s+gesehen|hat\s+(?:mir\s+)?geholfen|saw it|was there)/u.exec(text) || /(?:zeug(?:e|in|en)(?:\s+(?:ist|war|waren|sind))?|witness(?:\s+is|\s+was)?)[\s:]+([A-ZÄÖÜ][\p{L}-]+(?:\s+[A-ZÄÖÜ][\p{L}-]+)?)/u.exec(text);
  if (seen) draft.witnesses = seen[1];
  else if (/niemand (war dabei|hat es gesehen)|war allein|keine zeugen|alone|nobody saw/.test(t)) draft.witnesses = "Niemand";

  const missing: IncidentGap[] = [];
  if (!draft.siteName && draft.kind !== "wegeunfall" && sites.length) missing.push("site");
  if (!draft.place) missing.push("place");
  if (draft.kind !== "beinahe" && !draft.injury) missing.push("injury");
  if (draft.kind !== "beinahe" && !draft.care) missing.push("care");
  if (!draft.witnesses) missing.push("witnesses");
  return { draft, missing };
}
