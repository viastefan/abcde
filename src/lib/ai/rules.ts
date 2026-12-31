/**
 * Regel-Modus der KI (Master-Prompt §4 Fallbacks): Ohne Schlüssel oder
 * wenn das Modell nicht antwortet, bleibt das Feld nicht tot — die
 * Grund-Befehle werden per Muster erkannt und laufen über DIESELBE
 * Werkzeug-Schicht mit derselben Bestätigung:
 *
 *   „Plane Kerstin morgen 8–12 Uhr Praxis Sommer"   → Einsatz
 *   „Schreib dem Team: morgen 15 Minuten früher"    → Nachrichten
 *   „Notiz an Praxis Sommer: Fenster hat Sprung"    → Notiz/Schaden
 *   „Mach Plan-Vorschläge für nächste Woche"        → Plan-Vorschläge
 *   „Wer arbeitet heute?"                           → Antwort aus dem Plan
 *
 * „Gab es gestern Auffälligkeiten?"                  → Schicht-Bestätigung (unten)
 *
 * Reine Mustererkennung, keine Modellaufrufe.
 */
import { addDays } from "../assignment";
import { weekdayOf } from "../types";
import { draftAnnouncement } from "../ansage-draft";
import { draftFromText } from "./site-text";
import { LANG_LOCALE, type Lang } from "../i18n/core";
import type { ShiftReport } from "../shift-check-report";

export type RulePerson = { name: string; email: string };
export type RuleSite = { id: string; name: string };
export type PendingAction = { tool: string; input: Record<string, unknown> };
export type RuleResult =
  | { kind: "actions"; reply: string; actions: PendingAction[] }
  | { kind: "read"; question: "who" ; date: string }
  | { kind: "read"; question: "tasks" }
  | { kind: "none"; reply: string };

const DAYS: Record<string, number> = {
  montag: 0, mo: 0, dienstag: 1, di: 1, mittwoch: 2, mi: 2, donnerstag: 3, do: 3, freitag: 4, fr: 4, samstag: 5, sa: 5, sonntag: 6, so: 6,
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function dateFromText(text: string, today: string): string | null {
  const t = text.toLowerCase();
  if (/\bübermorgen\b/.test(t)) return addDays(today, 2);
  if (/\bmorgen\b/.test(t)) return addDays(today, 1);
  if (/\bheute\b/.test(t)) return today;
  const dm = /\b(\d{1,2})\.(\d{1,2})\.(\d{4})?/.exec(t);
  if (dm) {
    const y = dm[3] ? Number(dm[3]) : Number(today.slice(0, 4));
    let d = `${y}-${pad(Number(dm[2]))}-${pad(Number(dm[1]))}`;
    if (!dm[3] && d < today) d = `${y + 1}-${pad(Number(dm[2]))}-${pad(Number(dm[1]))}`;
    return /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d) ? d : null;
  }
  for (const [word, wd] of Object.entries(DAYS)) {
    if (new RegExp(`\\b(am\\s+)?${word}\\b`).test(t) && word.length > 2) {
      const diff = (wd - weekdayOf(today) + 7) % 7 || 7;
      return addDays(today, /\bnächste[nm]?\b/.test(t) && diff < 7 ? diff + 7 : diff);
    }
  }
  return null;
}

function time(tok: string): string | null {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(tok);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] || 0);
  if (h > 23 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

export function timeRange(text: string): { start: string; end: string } | null {
  const m = /(?:von\s+)?(\d{1,2}(?:[:.]\d{2})?)\s*(?:uhr\s*)?(?:bis|–|-)\s*(\d{1,2}(?:[:.]\d{2})?)/i.exec(text);
  if (!m) return null;
  const start = time(m[1]);
  const end = time(m[2]);
  return start && end && end > start ? { start, end } : null;
}

function findPerson(text: string, people: RulePerson[]): RulePerson | null {
  const t = ` ${text.toLowerCase()} `;
  for (const p of people) {
    const first = p.name.split(" ")[0].toLowerCase();
    if (first.length >= 2 && new RegExp(`[\\s,:](${first})[\\s,:.!?]`).test(t)) return p;
  }
  return null;
}

function findSite(text: string, sites: RuleSite[]): RuleSite | null {
  const t = text.toLowerCase();
  return [...sites].sort((a, b) => b.name.length - a.name.length).find((s) => t.includes(s.name.toLowerCase())) || null;
}

const after = (text: string) => {
  const i = text.indexOf(":");
  return i >= 0 ? text.slice(i + 1).trim() : "";
};

/** Alle Tage, die im Satz stehen, in der Reihenfolge des Satzes („vom 3.2. bis 7.2.", „morgen", „Freitag"). */
export function datesFromText(text: string, today: string): string[] {
  const out: string[] = [];
  const parts = text.split(/\b(?:bis|–|-)\b|\bbis zum\b/i);
  for (const part of parts.length > 1 ? parts : [text]) {
    const d = dateFromText(part, today);
    if (d) out.push(d);
  }
  return out;
}

const UNIT = "flaschen?|packungen?|pakete?|rollen?|kanister|stück|liter|l|kartons?|eimer|dosen?|beutel|paar|x";

/** Material aus einem Satz: Artikel mit Menge, Objekt, eilig. null = der Satz ist keine Bestellung. */
export function orderFromText(text: string, sites: RuleSite[]): { items: { label: string; qty: string }[]; site: RuleSite | null; urgent: boolean } | null {
  const t = text.toLowerCase().trim();
  if (/^(notiz|schaden|mangel|übergabe|frage|ansage|neue aufgabe|aufgabe|schreib|sag|frag)\b/.test(t)) return null;
  const asks = /\b(bestell\w*|nachbestell\w*|material)\b/.test(t) || /\b(ist|sind) (leer|alle|aus|aufgebraucht)\b/.test(t) || /\b(wir|ich) brauch\w* (neue[ns]?|mehr|noch|dringend)\b/.test(t) || /\bgeht (zur neige|aus)\b/.test(t);
  if (!asks) return null;
  const site = findSite(text, sites);
  const urgent = /\b(dringend|eilt|sofort|schnell|heute noch|asap)\b/.test(t);
  let rest = after(text) || text;
  if (site) rest = rest.replace(new RegExp(`\\b(für|in|bei|im|an|am|fürs)?\\s*(das objekt|die|der|das)?\\s*${site.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"), " ");
  rest = rest
    .replace(/\b(bitte|mal|uns|mir|wir|ich|nello|kannst du|könntest du|brauchen|brauche|braucht|bestellen|bestelle|bestell|nachbestellen|nachbestelle|material|dringend|eilt|sofort|schnell|heute noch|noch|neue[ns]?|mehr|ist|sind|leer|alle|aufgebraucht|geht zur neige|geht aus|es|das|den|die|der|fehlt|fehlen)\b/gi, " ")
    .replace(/[.!?:]/g, " ");
  const items = rest
    .split(/,|\bund\b|\bsowie\b|\+|;/i)
    .map((raw) => raw.replace(/\s+/g, " ").trim())
    .filter((raw) => raw.length > 1)
    .map((raw) => {
      const m = new RegExp(`^(\\d+(?:[.,]\\d+)?\\s*(?:${UNIT})?)\\s+(.+)$`, "i").exec(raw);
      const label = (m ? m[2] : raw).trim();
      return { label: label[0].toUpperCase() + label.slice(1), qty: m ? m[1].replace(/\s+/g, " ").trim() : "" };
    })
    .filter((i) => i.label.length > 1)
    .slice(0, 12);
  return { items, site, urgent };
}

export function parseRules(opts: {
  text: string;
  today: string;
  me: RulePerson;
  people: RulePerson[];
  /** Inhaberin der Firma: an sie gehen „Frag meinen Arbeitgeber …". */
  lead?: RulePerson | null;
  sites: RuleSite[];
  isAdmin: boolean;
  /** Nellos letzte Antwort: fragte sie nach Name oder Titel, ist der Text die Antwort darauf. */
  last?: string;
}): RuleResult {
  const { today, people, sites } = opts;
  let text = opts.text;
  if (opts.isAdmin && opts.last && /^Wie heißt das Objekt/.test(opts.last) && !/^(abbrechen|nein|stopp|egal)\b/i.test(text.trim())) text = `Neues Objekt: ${text}`;
  if (opts.last && /^Was ist zu tun\?/.test(opts.last) && !/^(abbrechen|nein|stopp|egal)\b/i.test(text.trim())) text = `Neue Aufgabe: ${text}`;
  const t = text.toLowerCase().trim();

  // Kurzes Hin und Her: normal antworten statt Beispiele aufzuzählen.
  const me = opts.me.name.split(" ")[0];
  if (/^(hi|hey|hallo|hello|servus|moin|grüß ?gott|guten (morgen|tag|abend)|na|yo)\b[\s!.,?👋]*(aven)?[\s!.?]*$/i.test(t)) return { kind: "none", reply: `Hallo ${me}! Was steht an?` };
  if (/^(danke|dankeschön|vielen dank|merci|super|passt|perfekt|top|ok|okay|cool)\b.{0,20}$/i.test(t)) return { kind: "none", reply: "Gern. Sag einfach Bescheid, wenn noch etwas ist." };
  // Klemmt etwas (auch aus dem Problem-Pop-up „Nello fragen"): sagen, was hilft, statt etwas anzulegen.
  if (/^ich habe ein problem\b|\b(schicht|app|stundello)\b.{0,40}\bnicht\b|\bstartet nicht\b/.test(t) && !/\b(aufgabe|melde|notiz|schreib|sag)\b|kommt nicht|arbeitet nicht/.test(t)) {
    const step = /standort|ort(ung)?\b|gps/.test(t) ? "Erlaube Stundello den Standort in den Einstellungen deines Handys und starte noch einmal."
      : /verbindung|netz|internet|offline|server/.test(t) ? "Prüfe kurz dein Netz, schalte notfalls das WLAN aus und versuch es noch einmal."
      : /schicht|start/.test(t) ? "Zieh die Seite einmal nach unten, damit sie neu lädt. Läuft schon eine Schicht, beende sie zuerst. Dann starte noch einmal."
      : "Schließ die App einmal ganz und öffne sie neu.";
    return { kind: "none", reply: `Das kriegen wir hin. ${step} Hilft das nicht, schüttle dein Handy und schreib uns.` };
  }
  if (/wie geht('?s| es)/.test(t)) return { kind: "none", reply: `Mir geht's gut, danke. Was kann ich dir abnehmen, ${me}?` };
  // Wer oder was dahintersteckt: Nello nennt keinen Namen und leugnet nichts (Stefan, 29.12.2026, 16:44).
  if (
    (/\b(claude|anthropic|chatgpt|openai|gpt|gemini|mistral|llama)\b/.test(t) && /\b(bist du|steckt|dahinter|basierst|l(ä|ae)ufst du|benutzt du|nutzt du|gebaut|trainiert)\b/.test(t)) ||
    /\bwelche[sr]? (ki|sprachmodell|modell|llm)\b.{0,40}\b(bist|steckt|dahinter|l(ä|ae)uft|nutzt|benutzt)/.test(t)
  )
    return { kind: "none", reply: "Ich bin Nello, der Assistent von Stundello. Hinter mir arbeitet ein Sprachmodell, welches, sage ich nicht. Was kann ich dir abnehmen?" };
  if (/(was kannst du|wer bist du|^hilfe\b)/.test(t))
    return { kind: "none", reply: opts.isAdmin ? "Ich bin Nello. Ich plane Einsätze, lege Aufgaben an, schreibe deinem Team, halte Notizen fest und sage dir, wer heute wo arbeitet. Geändert wird erst nach deinem OK." : "Ich bin Nello. Ich sage dir, wann du arbeitest und was offen ist, schreibe deinem Team und halte Notizen fest." };

  // Fragen an den Plan
  if (/^wer\b.*\b(arbeitet|ist|hat).*(heute|morgen|übermorgen|\d{1,2}\.\d{1,2}\.)/.test(t) || /^wer arbeitet/.test(t)) {
    return { kind: "read", question: "who", date: dateFromText(t, today) || today };
  }
  if (/(offene|offen)\b.*aufgaben|aufgaben.*offen/.test(t)) return { kind: "read", question: "tasks" };

  // Objekt anlegen
  if (opts.isAdmin && /\bobjekte?\b/.test(t) && !/\baufgabe/.test(t) && /\b(leg|lege|anleg|anlegen|erstell|erstelle|erstellen|mach|mache|neues?|füg|füge|hinzufügen|brauche)\b/.test(t)) {
    const d = draftFromText(text);
    if (!d.name) return { kind: "none", reply: "Wie heißt das Objekt und wo ist es? Zum Beispiel: „Neues Objekt: Praxis Sommer, Hauptstr. 5, Landshut“." };
    return { kind: "actions", reply: `Das werde ich tun: Objekt „${d.name}“ anlegen.`, actions: [{ tool: "schifta_site_create", input: { name: d.name, address: d.address, note: d.note } }] };
  }

  // Aufgabe anlegen: „Neue Aufgabe: Fenster putzen morgen für Kerstin"
  if (/\baufgaben?\b/.test(t) && /\b(leg|lege|anlegen|erstell|erstelle|erstellen|mach|mache|neue|füg|füge|hinzufügen|brauche)\b/.test(t)) {
    const person = findPerson(text, people) || opts.me;
    const site = findSite(text, sites);
    const date = dateFromText(text, today) || today;
    let title = (after(text) || text.replace(/^.*?\baufgaben?\b/i, "")).replace(/\b(über)?morgen\b|\bheute\b|\b(am\s+)?\d{1,2}\.\d{1,2}\.(\d{4})?/gi, " ");
    title = title.replace(new RegExp(`\\b(für|an)\\s+${person.name.split(" ")[0]}\\b`, "i"), " ");
    if (site) title = title.replace(new RegExp(`\\b(in|bei|im|an|am)?\\s*${site.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"), " ");
    title = title.replace(/^[\s,:]*(für mich|für uns|an|anlegen|erstellen|hinzu|hinzufügen)?[\s,.!]*$/i, "").replace(/\s+/g, " ").replace(/^[\s,:]+|[\s,.!]+$/g, "");
    if (title.length < 3) return { kind: "none", reply: "Was ist zu tun? Zum Beispiel: „Fenster putzen morgen“." };
    title = title[0].toUpperCase() + title.slice(1);
    return {
      kind: "actions",
      reply: `Das werde ich tun: Aufgabe „${title}“ für ${person.email === opts.me.email ? "dich" : person.name.split(" ")[0]} anlegen.`,
      actions: [{ tool: "schifta_task_create", input: { forEmail: person.email, title, date, ...(site ? { siteName: site.name } : {}) } }],
    };
  }
  // Einladen per Satz: „Lade anna@firma.de ein" (Stefan, 30.12.2026, 22:05: alles per Sprechen auslösen).
  if (opts.isAdmin && /\b(einladen|lade|einladung|lad)\b/.test(t)) {
    const mail = /[\w.+-]+@[\w-]+(\.[\w-]+)+/.exec(text)?.[0];
    if (!mail) return { kind: "none", reply: "Wen soll ich einladen? Nenne die E-Mail-Adresse, zum Beispiel: „Lade anna@beispiel.de ein“." };
    const site = findSite(text, sites);
    return {
      kind: "actions",
      reply: `Das werde ich tun: ${mail} per E-Mail in deine Firma einladen${site ? `, für ${site.name}` : ""}.`,
      actions: [{ tool: "schifta_team_invite", input: { email: mail.toLowerCase(), ...(site ? { site: site.name } : {}) } }],
    };
  }

  // Material bestellen oder als fehlend melden: „Bestell 3 Flaschen Glasreiniger und Müllsäcke für Praxis Sommer".
  const order = orderFromText(text, sites);
  if (order) {
    if (!order.items.length) return { kind: "none", reply: "Was fehlt? Zum Beispiel: „Bestell 3 Flaschen Glasreiniger für Praxis Sommer“." };
    if (!opts.isAdmin && !order.site) return { kind: "none", reply: "Für welches Objekt ist das Material?" };
    const list = order.items.map((i) => (i.qty ? `${i.qty} ${i.label}` : i.label)).join(", ");
    return {
      kind: "actions",
      reply: `Das werde ich tun: Material ${opts.isAdmin ? "bestellen" : "melden"}${order.site ? ` für ${order.site.name}` : ""}: ${list}${order.urgent ? ". Es eilt" : ""}.`,
      actions: [{ tool: "schifta_material_order", input: { items: order.items, ...(order.site ? { siteName: order.site.name } : {}), ...(order.urgent ? { urgent: true } : {}) } }],
    };
  }

  // Urlaub oder frei beantragen: „Ich brauche Urlaub vom 3.2. bis 7.2."
  if (/\b(urlaub|frei nehmen|freinehmen|frei haben|freien tag|frei bekommen)\b/.test(t) && /\b(ich|mir|mein|brauche|möchte|will|hätte|beantrag\w*|nehme|trag)\b/.test(t)) {
    const days = datesFromText(text, today);
    if (!days.length) return { kind: "none", reply: "Von wann bis wann? Zum Beispiel: „Urlaub vom 3.2. bis 7.2.“." };
    const from = days[0], to = days[1] && days[1] >= from ? days[1] : from;
    const show = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
    return {
      kind: "actions",
      reply: `Das werde ich tun: ${/urlaub/.test(t) ? "Urlaub" : "Frei"} ${from === to ? `am ${show(from)}` : `vom ${show(from)} bis ${show(to)}`} beantragen. Die Leitung entscheidet.`,
      actions: [{ tool: "schifta_absence_request", input: { kind: /urlaub/.test(t) ? "urlaub" : "sonstiges", from, to } }],
    };
  }

  // Besonderes in der Schicht (Dreck, Kot, Scherben, Schimmel …): wird an die laufende Schicht gehängt, Admin erfährt es sofort.
  const mess = /\b(kot|urin|erbrochen\w*|scherben|blut|spritze|nadel|schimmel|ungeziefer|kakerlake\w*|mäuse|maus|ratte\w*|wasserschaden|überschwemmt|verschmutzt|dreck\w*|schmutz\w*|müll|gestunken|stinkt)\b/;
  if ((/^(besonderes|besonderheit|melde|meldung|auffällig\w*)\b/.test(t) || mess.test(t)) && !/\baufgaben?\b/.test(t) && !/^(notiz|notiere|schaden|übergabe|mangel)\b/.test(t)) {
    const body = (after(text) || text.replace(/^\s*(besonderes|besonderheit|melde|meldung)\b\s*/i, "")).trim();
    const site = findSite(text, sites);
    const topic = /\b(kot|urin|erbrochen\w*|dreck\w*|schmutz\w*|verschmutzt|müll|stinkt|gestunken)\b/.test(t) ? "verschmutzung" : /\b(scherben|blut|spritze|nadel|schimmel|wasserschaden|überschwemmt|ungeziefer|kakerlake\w*|ratte\w*|mäuse|maus)\b/.test(t) ? "gefahr" : /gefunden/.test(t) ? "fund" : "sonstiges";
    if (body.length >= 3)
      return {
        kind: "actions",
        reply: `Das werde ich tun: Besonderes${site ? ` bei ${site.name}` : ""} an deine Schicht hängen und die Leitung informieren.`,
        actions: [{ tool: "schifta_note_create", input: { text: body, kind: "besonderheit", topic, siteName: site?.name } }],
      };
  }

  // Notiz / Schaden / Übergabe
  if (/^(notiz|notiere|schaden|übergabe|mangel)\b/.test(t)) {
    const body = after(text) || text.replace(/^\s*(notiz|notiere|schaden|übergabe|mangel)\b\s*/i, "");
    const site = findSite(text.split(":")[0] || text, sites) || findSite(text, sites);
    const kind = /^(schaden|mangel)|kaputt|defekt|sprung|beschädigt|undicht/.test(t) ? "schaden" : /^übergabe/.test(t) ? "uebergabe" : /\?$/.test(t) ? "frage" : "hinweis";
    if (!body.trim()) return { kind: "none", reply: "Was soll in der Notiz stehen? Zum Beispiel: „Notiz an Praxis Sommer: Seife fehlt“." };
    return {
      kind: "actions",
      reply: `Das werde ich tun: ${kind === "schaden" ? "Schaden" : kind === "uebergabe" ? "Übergabe" : "Notiz"}${site ? ` an ${site.name}` : ""} festhalten.`,
      actions: [{ tool: "schifta_note_create", input: { text: body.trim(), kind, siteName: site?.name } }],
    };
  }

  // Räume und Prioritäten: „In der Praxis Dr. Sommer zuerst WC, dann Küche", „Räume Büro am Stadtpark: Flur zuletzt"
  if (/\b(räume?|priorität(?:en)?|prio|zuerst|zuletzt|als erstes|ganz (?:nach )?(?:oben|unten))\b/.test(t)) {
    const site = findSite(text, sites);
    if (site) {
      const words = site.name.toLowerCase().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      const wish = text.replace(new RegExp(words.join("\\s+"), "i"), " ").replace(/^\s*(?:bitte\s+)?(?:(?:ordne|setze?|stell\w*|änder\w*|mach\w*)\s+)?(?:die\s+)?(?:räume?|prioritäten)?\s*(?:(?:im|in der|in|am|beim|bei|für|vom|von)\s+)?(?:objekt\s*)?[:,]?\s*/i, "").replace(/\s+/g, " ").trim();
      if (wish.length > 3) return { kind: "actions", reply: `Das werde ich tun: Räume in ${site.name} neu ordnen.`, actions: [{ tool: "schifta_rooms_set", input: { siteName: site.name, wish } }] };
    }
  }

  // Ansage ans Team, mit Lesebestätigung: „Ansage an alle: …", „Schreib eine Ansage, dass …", „Frag alle, wer Samstag kann"
  if (/^(?:bitte\s+)?(?:neue\s+)?ansage\b|^\S+\s+(?:(?:mir|bitte|eine|neue|kurze)\s+)*ansage\b|^frag(?:e)?\s+(?:alle|das team|die leute)\b/.test(t)) {
    const d = draftAnnouncement(text, { sites: sites.map((s) => s.name), people: people.map((p) => p.name), lang: "de" });
    if (!d.body || /^(eine )?ansage/i.test(d.body)) return { kind: "none", reply: "Was sollen alle wissen? Zum Beispiel: „Ansage an alle: Der Schlüssel liegt ab morgen im Kasten“." };
    const to = d.sites.length ? d.sites.join(", ") : d.people.length ? d.people.join(", ") : "alle";
    return {
      kind: "actions",
      reply: `Das werde ich tun: Ansage an ${to} ${d.publishDay ? "planen" : "senden"}.`,
      actions: [{
        tool: "schifta_announcement_create",
        input: {
          body: d.body, important: d.important || undefined, options: d.options.length ? d.options : undefined, sites: d.sites.length ? d.sites : undefined,
          people: d.people.length ? people.filter((p) => d.people.includes(p.name)).map((p) => p.email) : undefined, date: d.publishDay, startTime: d.publishTime, until: d.until,
        },
      }],
    };
  }

  // „Frag meinen Arbeitgeber, ob ich heute zur Schicht muss" (Stefan, 30.12.2026, 03:09): wird eine Nachricht an die Leitung, zum Bestätigen.
  const boss = /^(?:bitte\s+)?(?:frag|frage|schreib|schreibe|sag|sage)\s+(?:mal\s+)?(?:bitte\s+)?(?:mein(?:e[nmr]?)?|de[nmr]|die|unsere[nmr]?)\s+(arbeitgeber(?:in)?|chef(?:in)?|leitung|inhaber(?:in)?|boss|vorgesetzten?)\b[\s,:]*(.*)$/i.exec(text.trim());
  if (boss) {
    const to = opts.lead && opts.lead.email !== opts.me.email.toLowerCase() ? opts.lead : null;
    if (!to) return { kind: "none", reply: "Du bist selbst die Leitung dieser Firma. Wem soll ich schreiben? Nenne den Vornamen oder „dem Team“." };
    let ask = boss[2].trim().replace(/[.?!]+$/, "");
    if (!ask) return { kind: "none", reply: `Was soll ich ${to.name.split(" ")[0]} fragen? Zum Beispiel: „Frag meinen Arbeitgeber, ob ich heute zur Schicht muss“.` };
    // Aus „ob ich heute zur Schicht muss" wird die Frage in der Ich-Form: „Muss ich heute zur Schicht?"
    const ob = /^(?:,\s*)?ob\s+ich\s+(.+?)\s+(muss|soll|kann|darf|brauche)$/i.exec(ask);
    ask = ob ? `${ob[2][0].toUpperCase()}${ob[2].slice(1).toLowerCase()} ich ${ob[1]}?` : `${ask[0].toUpperCase()}${ask.slice(1)}${/^(ob|wann|wo|wie|was|warum|wer|welche)/i.test(ask) ? "?" : ""}`;
    return { kind: "actions", reply: `Das werde ich tun: ${to.name.split(" ")[0]} im Chat fragen: „${ask}“`, actions: [{ tool: "schifta_chat_send", input: { toEmail: to.email, body: ask } }] };
  }
  // Nachricht
  if (/^(schreib|schreibe|sag|sage|nachricht|teile)\b/.test(t)) {
    const body = after(text);
    if (!body) return { kind: "none", reply: "Was soll in der Nachricht stehen? Zum Beispiel: „Schreib dem Team: morgen bitte 15 Minuten früher“." };
    const head = text.split(":")[0];
    const toTeam = /\b(team|allen|alle)\b/i.test(head);
    const person = toTeam ? null : findPerson(head, people);
    const targets = toTeam ? people.filter((p) => p.email !== opts.me.email.toLowerCase()) : person ? [person] : [];
    if (!targets.length) return { kind: "none", reply: "An wen soll die Nachricht gehen? Nenne den Vornamen oder „dem Team“." };
    return {
      kind: "actions",
      reply: `Das werde ich tun: Nachricht an ${toTeam ? `das Team (${targets.length})` : targets[0].name} senden.`,
      actions: targets.slice(0, 20).map((p) => ({ tool: "schifta_chat_send", input: { toEmail: p.email, body } })),
    };
  }

  // Plan-Vorschläge für einen Zeitraum
  if (/(plan|einteil)/.test(t) && /(woche|monat)/.test(t) && !timeRange(text)) {
    const monday = addDays(today, -weekdayOf(today));
    let from = /nächste/.test(t) ? addDays(monday, 7) : today;
    let to = /nächste/.test(t) ? addDays(monday, 13) : addDays(monday, 6);
    if (/monat/.test(t)) {
      const [y, m] = today.split("-").map(Number);
      const nm = /nächste/.test(t) ? m + 1 : m;
      const yy = nm > 12 ? y + 1 : y;
      const mm = nm > 12 ? 1 : nm;
      const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
      from = /nächste/.test(t) ? `${yy}-${pad(mm)}-01` : today;
      to = `${yy}-${pad(mm)}-${pad(last)}`;
    }
    return {
      kind: "actions",
      reply: `Das werde ich tun: Plan-Vorschläge für ${from} bis ${to} erstellen.`,
      actions: [{ tool: "schifta_plan_propose", input: { from, to } }],
    };
  }

  // Einsatz anlegen
  const range = timeRange(text);
  if (range && /(plan|einsatz|schicht|trag|arbeitet|soll|bucht?)/.test(t)) {
    const person = findPerson(text, people) || (opts.isAdmin ? null : opts.me);
    const date = dateFromText(text, today);
    const site = findSite(text, sites);
    if (!person) return { kind: "none", reply: "Für wen ist der Einsatz? Nenne den Vornamen." };
    if (!date) return { kind: "none", reply: "Für welchen Tag? Zum Beispiel „morgen“ oder „am 18.12.“." };
    return {
      kind: "actions",
      reply: `Das werde ich tun: ${person.name.split(" ")[0]} am ${date.slice(8, 10)}.${date.slice(5, 7)}. von ${range.start} bis ${range.end} Uhr${site ? ` in ${site.name}` : ""} einplanen.`,
      actions: [
        {
          tool: "schifta_schedule_create",
          input: { forEmail: person.email, date, startTime: range.start, endTime: range.end, title: site?.name || "Einsatz", label: site?.name },
        },
      ],
    };
  }

  // Beispiele mit echten Namen aus der Firma.
  const who = people.find((p) => p.email !== opts.me.email.toLowerCase())?.name.split(" ")[0] || me;
  const where = sites[0]?.name;
  return {
    kind: "none",
    reply: opts.isAdmin
      ? `Das habe ich nicht ganz verstanden. Sag es mir zum Beispiel so:\n\n${where ? `„Plane ${who} morgen 8–12 Uhr, ${where}“` : "„Neues Objekt: Praxis Sommer, Hauptstr. 5, Landshut“"}\n„Neue Aufgabe: Fenster putzen morgen“\n„Wer arbeitet heute?“`
      : `Das habe ich nicht ganz verstanden. Frag mich zum Beispiel:\n\n„Welche Aufgaben sind offen?“${where ? `\n„Notiz an ${where}: Seife fehlt“` : ""}`,
  };
}

/* ── Schichten: die Leitung fragt, Nello liest die Schicht-Bestätigung vor (Stefan, 30.12.2026, L4) ──────────────
 * Feste Regel, immer vor jedem Sprachmodell. Quelle ist allein lib/shift-check-report.ts (aus gespeicherten Daten
 * und Protokoll). Krankmeldungen, Unfälle und Lohn kommen darin nicht vor und werden hier nicht beantwortet. */

export type ShiftQuestion = {
  kind: "issues" | "log" | "early";
  from: string;
  to: string;
  /** Kein Tag genannt: die letzten sieben Tage. */
  open: boolean;
  email?: string;
};

export type AskedShift = { email: string; name: string; label?: string; startAt: string; endAt?: string; minutes: number; report: ShiftReport; approval?: "freigegeben" | "zurueck" };

const SHIFT_WORD = /schicht|einsatz|einsätze|shift|zmian|смен/;
const ASK_EARLY = /\bwer\b.{0,40}\bfrüh(er)?\b.{0,30}(beendet|aufgehört|feierabend|gegangen|schluss|fertig)|\bwer\b.{0,20}(hat|ist).{0,20}früh(er)? (beendet|gegangen|fertig)|\bwho\b.{0,30}(finished|left|ended|stopped).{0,20}early|\bkto\b.{0,40}wcześniej|кто.{0,40}раньше/u;
const ASK_LOG = /(was|alles).{0,30}protokolliert|protokoll.{0,30}(schicht|einsatz)|(schicht|einsatz).{0,30}protokoll|what.{0,30}(logged|recorded)|co.{0,30}(zapisan|zarejestrowan)|что.{0,30}(записано|зафиксировано|в протоколе)/u;
const ASK_ISSUES = /auffällig|(alles|hat alles).{0,30}(gepasst|geklappt|in ordnung)|(fehler|problem|meldung|beanstandung)\w*.{0,40}(schicht|einsatz)|(schicht|einsatz).{0,40}(fehler|problem|meldung|beanstandung|gepasst|gelaufen|passt)|(anything|something).{0,15}(unusual|wrong)|(issues?|problems?).{0,30}shift|shift.{0,30}(issues?|problems?|fine|go)|nieprawidłow|(problem|uwag)\S*.{0,30}zmian|zmian\S*.{0,30}(problem|uwag|w porządku)|(проблем|замечани|нарушен)\S*.{0,30}смен|смен\S*.{0,30}(проблем|замечани|нарушен|в порядке)/u;

const WEEKDAYS: [RegExp, number][] = [
  [/montag|monday|poniedział|понедельник/, 0], [/dienstag|tuesday|wtorek|вторник/, 1], [/mittwoch|wednesday|środ[aę]|среду?\b/, 2], [/donnerstag|thursday|czwartek|четверг/, 3],
  [/freitag|friday|piątek|пятниц/, 4], [/samstag|saturday|sobot|суббот/, 5], [/sonntag|sunday|niedziel|воскресен/, 6],
];

function pastRange(t: string, today: string): { from: string; to: string; open: boolean } {
  const one = (d: string) => ({ from: d, to: d, open: false });
  if (/vorgestern|day before yesterday|przedwczoraj|позавчера/.test(t)) return one(addDays(today, -2));
  if (/gestern|yesterday|wczoraj|вчера/.test(t)) return one(addDays(today, -1));
  if (/heute|today|dzisiaj|dziś|сегодня/.test(t)) return one(today);
  const monday = addDays(today, -weekdayOf(today));
  if (/letzten? woche|last week|zeszł\S* tygodni|прошл\S* недел/.test(t)) return { from: addDays(monday, -7), to: addDays(monday, -1), open: false };
  if (/diese[rn]? woche|this week|tym tygodni|этой недел/.test(t)) return { from: monday, to: today, open: false };
  const dm = /(\d{1,2})\.(\d{1,2})\.(\d{4})?/.exec(t);
  if (dm) {
    let d = `${dm[3] || today.slice(0, 4)}-${pad(Number(dm[2]))}-${pad(Number(dm[1]))}`;
    if (!dm[3] && d > today) d = `${Number(today.slice(0, 4)) - 1}${d.slice(4)}`;
    return one(d);
  }
  const day = WEEKDAYS.find(([re]) => re.test(t));
  if (day) return one(addDays(today, -((weekdayOf(today) - day[1] + 7) % 7)));
  return { from: addDays(today, -6), to: today, open: true };
}

/** Ist das eine Frage zu Schichten? Befehle („Melde …", „Notiz: …") und alles zu Lohn oder Gesundheit sind es nie. */
export function shiftQuestion(text: string, today: string, people: RulePerson[], me: string): ShiftQuestion | null {
  const t = text.toLowerCase().trim();
  if (!t || t.length > 200 || t.includes(":")) return null;
  if (/^(neue|neues|melde|meldung|besonderes|notiz|notiere|schreib|sag|plane|leg|lege|erstell|frag|mach|ansage)\b/.test(t)) return null;
  if (/lohn|gehalt|verdient|geld|salary|wage|krank|unfall|sick|accident|startet nicht|nicht starten|ich habe ein problem/.test(t)) return null;
  const kind = ASK_EARLY.test(t) ? "early" : ASK_LOG.test(t) ? "log" : ASK_ISSUES.test(t) ? "issues" : null;
  if (!kind) return null;
  // „Auffällig" allein reicht nicht: es braucht eine Frage oder das Wort Schicht.
  if (!/\?$/.test(t) && !SHIFT_WORD.test(t) && !/^(was|wer|gab|gibt|war|ist|hat|zeig|what|who|did|any|was|co|kto|czy|что|кто|были?|есть)(\s|$)/.test(t)) return null;
  const named = people.find((p) => {
    const first = p.name.split(" ")[0].toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return first.length > 1 && new RegExp(`(^|[^\\p{L}])${first}(s|'s|’s)?(?![\\p{L}])`, "u").test(t);
  });
  const own = /\b(mein(er|e|em|en)?|my|moj\S*)\b|(^|\s)мо(ей|я|ю|их)(\s|$)/u.test(t);
  return { kind, ...pastRange(t, today), ...(named ? { email: named.email.toLowerCase() } : own ? { email: me.toLowerCase() } : {}) };
}

const TALK: Record<Lang, { none: string; noEarly: string; more: (n: number) => string; fine: (n: number) => string; ok: string; back: string; wait: string; own: string; span: string }> = {
  de: { none: "Dazu habe ich keine beendete Schicht gefunden.", noEarly: "Niemand hat früher beendet.", more: (n) => `Weitere Schichten: ${n}`, fine: (n) => `Ohne Auffälligkeiten: ${n}`, ok: "Freigegeben", back: "Zurückgeschickt", wait: "Noch nicht freigegeben", own: "Du siehst hier nur deine eigenen Schichten.", span: "Letzte 7 Tage" },
  en: { none: "I found no finished shift for that.", noEarly: "Nobody ended early.", more: (n) => `More shifts: ${n}`, fine: (n) => `Nothing unusual: ${n}`, ok: "Approved", back: "Sent back", wait: "Not approved yet", own: "You can only see your own shifts here.", span: "Last 7 days" },
  pl: { none: "Nie znalazłem zakończonej zmiany.", noEarly: "Nikt nie skończył wcześniej.", more: (n) => `Pozostałe zmiany: ${n}`, fine: (n) => `Bez uwag: ${n}`, ok: "Zatwierdzona", back: "Odesłana", wait: "Jeszcze niezatwierdzona", own: "Widzisz tu tylko własne zmiany.", span: "Ostatnie 7 dni" },
  ru: { none: "Завершённых смен не нашлось.", noEarly: "Никто не закончил раньше.", more: (n) => `Ещё смен: ${n}`, fine: (n) => `Без замечаний: ${n}`, ok: "Подтверждена", back: "Возвращена", wait: "Ещё не подтверждена", own: "Здесь ты видишь только свои смены.", span: "Последние 7 дней" },
};

/** Der Hinweis für alle ohne Leitung, die nach anderen fragen. */
export const onlyOwnShifts = (lang: Lang) => TALK[lang].own;

export function shiftAnswer(q: ShiftQuestion, shifts: AskedShift[], lang: Lang): string {
  const say = TALK[lang];
  const locale = LANG_LOCALE[lang];
  const at = (iso: string) => new Date(iso).toLocaleTimeString(locale, { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const head = (s: AskedShift) => [
    s.name.split(" ")[0], s.label, new Date(s.startAt).toLocaleDateString(locale, { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short" }),
    `${at(s.startAt)}–${s.endAt ? at(s.endAt) : "…"}`,
  ].filter(Boolean).join(", ");
  const list = [...shifts].sort((a, b) => b.startAt.localeCompare(a.startAt));
  const span = q.open ? `${say.span}.\n` : "";
  if (!list.length) return span + say.none;
  const block = (s: AskedShift, lines: string[]) => [head(s), ...lines.map((l) => `• ${l}`)].join("\n");

  if (q.kind === "early") {
    const early = list.flatMap((s) => {
      const i = s.report.items.filter((x) => x.level === "finding").findIndex((x) => x.code === "early.end");
      return i < 0 ? [] : [block(s, [s.report.texts[lang].findings[i]])];
    });
    return span + (early.length ? early.join("\n\n") : say.noEarly);
  }
  if (q.kind === "log") {
    const out = list.slice(0, 5).map((s) => {
      const t = s.report.texts[lang];
      return block(s, [`${Math.floor(s.minutes / 60)} h ${pad(s.minutes % 60)} min`, ...t.findings, ...t.notes, ...t.facts, s.approval === "freigegeben" ? say.ok : s.approval === "zurueck" ? say.back : say.wait]);
    });
    if (list.length > 5) out.push(say.more(list.length - 5));
    return span + out.join("\n\n");
  }
  const look = list.filter((s) => !s.report.ok);
  const fine = list.filter((s) => s.report.ok);
  if (!look.length) return span + fine.slice(0, 6).map((s) => block(s, [s.report.texts[lang].title, ...s.report.texts[lang].notes])).join("\n\n") + (fine.length > 6 ? `\n\n${say.fine(fine.length - 6)}` : "");
  const out = look.slice(0, 6).map((s) => block(s, s.report.texts[lang].findings));
  if (look.length > 6) out.push(say.more(look.length - 6));
  if (fine.length) out.push(say.fine(fine.length));
  return span + out.join("\n\n");
}
