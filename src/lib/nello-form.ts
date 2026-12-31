/**
 * Nello füllt jede Eingabe aus (Stefan, 26.12.2026, 10:13): Man erzählt es, die Felder füllen sich, und Nello fragt
 * gezielt nur nach dem, was noch fehlt. Ein Thema je Formular, dieselben Feldnamen wie die jeweilige Schnittstelle.
 *
 * Nur feste Regeln, kein Sprachmodell: das geht sofort, kostet nichts und hält Gesundheitsangaben (Unfall, krank) auf
 * unserem Server. Erfunden wird nichts. Gespeichert wird hier nichts: abgeschickt wird immer erst mit der Taste.
 */
import { extractDateRange } from "./aiparse";
import { RESULT_MIN } from "./market-rules";
import { readIncident } from "./incident-read";
import { SERVICES } from "./onsite-data";
import type { Lang } from "./i18n/core";

export const TOPICS = ["unfall", "nachtrag", "abwesenheit", "beanstandung", "material", "formular", "auftrag", "objekt", "einsatz"] as const;
export type Topic = (typeof TOPICS)[number];
export type Fields = Record<string, unknown>;
export type Ask = { field: string; question: string; options?: { label: string; value: string }[] };
export type Filled = { fields: Fields; ask: Ask | null; left: number };
/** Felder eines eigenen Formulars der Firma: Nello fragt sie der Reihe nach ab. */
export type FormSpec = { id: string; label: string; type: string; options?: string[]; required?: boolean };
/** `rooms`: ob beim neuen Objekt nach Räumen gefragt wird (erst ab Plus lassen sie sich speichern). */
/** `people`: Namen im Team, nur für „einsatz" (wer arbeitet). */
type Ctx = { sites: string[]; lang: Lang; now?: Date; form?: FormSpec[]; rooms?: boolean; people?: string[] };

const pad = (n: number) => String(n).padStart(2, "0");
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, "");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const berlin = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d);
const shift = (day: string, by: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + by); return d.toISOString().slice(0, 10); };
const dow = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;

/* ── Fragen und Antworten in vier Sprachen ─────────────────────────────── */

type Q = Record<Lang, string>;
const ASK: Record<string, Q> = {
  siteName: { de: "Bei welchem Objekt?", en: "Which site?", pl: "W którym obiekcie?", ru: "На каком объекте?" },
  date: { de: "An welchem Tag?", en: "Which day?", pl: "Którego dnia?", ru: "В какой день?" },
  startTime: { de: "Wann hast du angefangen?", en: "When did you start?", pl: "O której zacząłeś?", ru: "Когда ты начал?" },
  endTime: { de: "Wann hast du aufgehört?", en: "When did you finish?", pl: "O której skończyłeś?", ru: "Когда ты закончил?" },
  breakMinutes: { de: "Hattest du Pause?", en: "Did you take a break?", pl: "Czy miałeś przerwę?", ru: "Была ли пауза?" },
  reason: { de: "Warum fehlt die Zeit?", en: "Why is the time missing?", pl: "Dlaczego brakuje czasu?", ru: "Почему нет времени?" },
  kind: { de: "Was ist es?", en: "What is it?", pl: "Co to jest?", ru: "Что это?" },
  from: { de: "Ab wann?", en: "From when?", pl: "Od kiedy?", ru: "С какого дня?" },
  to: { de: "Bis wann?", en: "Until when?", pl: "Do kiedy?", ru: "До какого дня?" },
  text: { de: "Was ist nicht in Ordnung?", en: "What is wrong?", pl: "Co jest nie tak?", ru: "Что не в порядке?" },
  room: { de: "In welchem Raum?", en: "Which room?", pl: "W którym pomieszczeniu?", ru: "В каком помещении?" },
  items: { de: "Was wird gebraucht?", en: "What do you need?", pl: "Czego potrzeba?", ru: "Что нужно?" },
  place: { de: "Wo genau ist es passiert?", en: "Where exactly did it happen?", pl: "Gdzie dokładnie to się stało?", ru: "Где именно это случилось?" },
  injury: { de: "Was ist verletzt?", en: "What is injured?", pl: "Co jest zranione?", ru: "Что повреждено?" },
  care: { de: "Wurdest du versorgt?", en: "Were you treated?", pl: "Czy udzielono pomocy?", ru: "Тебе оказали помощь?" },
  // Auftrag für den Marktplatz (Stefan, 26.12.2026, 10:53: „Aufträge nur mit Nello einstellen").
  "auftrag.siteName": { de: "Wo wird jemand gebraucht?", en: "Where do you need someone?", pl: "Gdzie kogoś potrzebujesz?", ru: "Где нужен человек?" },
  "auftrag.date": { de: "An welchem Tag?", en: "Which day?", pl: "Którego dnia?", ru: "В какой день?" },
  "auftrag.startTime": { de: "Wann geht es los?", en: "When does it start?", pl: "O której zaczyna się praca?", ru: "Во сколько начало?" },
  "auftrag.endTime": { de: "Bis wann?", en: "Until when?", pl: "Do której?", ru: "До скольки?" },
  "auftrag.kind": { de: "Welche Arbeit ist es?", en: "What kind of work is it?", pl: "Jaka to praca?", ru: "Какая это работа?" },
  "auftrag.spots": { de: "Wie viele Leute?", en: "How many people?", pl: "Ile osób?", ru: "Сколько человек?" },
  "auftrag.amount": { de: "Was zahlst du je Person für den ganzen Auftrag?", en: "What do you pay per person for the whole job?", pl: "Ile płacisz za osobę za całe zlecenie?", ru: "Сколько платишь на человека за весь заказ?" },
  "auftrag.note": { de: "Was soll am Ende fertig sein?", en: "What should be done at the end?", pl: "Co ma być gotowe na koniec?", ru: "Что должно быть готово в конце?" },
  // Einsatz planen mit Nello (Stefan, 30.12.2026, 14:19: „mit nello wie besprochen oder manuell").
  "einsatz.who": { de: "Wer arbeitet?", en: "Who is working?", pl: "Kto pracuje?", ru: "Кто работает?" },
  "einsatz.date": { de: "An welchem Tag?", en: "Which day?", pl: "Którego dnia?", ru: "В какой день?" },
  "einsatz.startTime": { de: "Wann geht es los?", en: "When does it start?", pl: "O której start?", ru: "Во сколько начало?" },
  "einsatz.endTime": { de: "Bis wann?", en: "Until when?", pl: "Do której?", ru: "До скольки?" },
  "einsatz.siteName": { de: "In welchem Objekt?", en: "At which site?", pl: "W którym obiekcie?", ru: "На каком объекте?" },
  // Neues Objekt im Gespräch mit Nello (Stefan, 30.12.2026, 05:06).
  "objekt.name": { de: "Wie heißt das Objekt?", en: "What is the site called?", pl: "Jak nazywa się obiekt?", ru: "Как называется объект?" },
  "objekt.kind": { de: "Was für ein Objekt ist es?", en: "What kind of site is it?", pl: "Jaki to obiekt?", ru: "Что это за объект?" },
  "objekt.address": { de: "Wo ist es?", en: "Where is it?", pl: "Gdzie to jest?", ru: "Где он находится?" },
  "objekt.services": { de: "Welche Reinigung ist dort dran?", en: "What cleaning is needed there?", pl: "Jakie sprzątanie jest tam potrzebne?", ru: "Какая уборка там нужна?" },
  "objekt.rooms": { de: "Welche Räume gibt es?", en: "Which rooms are there?", pl: "Jakie są tam pomieszczenia?", ru: "Какие там помещения?" },
  "objekt.team": { de: "Wen lade ich dazu ein? Nenn die E-Mail.", en: "Who should I invite? Tell me the email.", pl: "Kogo zaprosić? Podaj e-mail.", ru: "Кого пригласить? Назови e-mail." },
  witnesses: { de: "Hat es jemand gesehen?", en: "Did anyone see it?", pl: "Czy ktoś to widział?", ru: "Кто-нибудь это видел?" },
};
const WORD: Record<string, Q> = {
  today: { de: "Heute", en: "Today", pl: "Dzisiaj", ru: "Сегодня" }, yesterday: { de: "Gestern", en: "Yesterday", pl: "Wczoraj", ru: "Вчера" },
  before: { de: "Vorgestern", en: "Two days ago", pl: "Przedwczoraj", ru: "Позавчера" }, tomorrow: { de: "Morgen", en: "Tomorrow", pl: "Jutro", ru: "Завтра" },
  none: { de: "Ohne", en: "None", pl: "Bez", ru: "Без" }, one: { de: "Nur der Tag", en: "Just that day", pl: "Tylko ten dzień", ru: "Только этот день" },
  urlaub: { de: "Urlaub", en: "Vacation", pl: "Urlop", ru: "Отпуск" }, krank: { de: "Krank", en: "Sick", pl: "Choroba", ru: "Болезнь" }, sonstiges: { de: "Sonstiges", en: "Other", pl: "Inne", ru: "Другое" },
  forgotStart: { de: "Starten vergessen", en: "Forgot to start", pl: "Zapomniałem zacząć", ru: "Забыл начать" }, forgotEnd: { de: "Beenden vergessen", en: "Forgot to stop", pl: "Zapomniałem zakończyć", ru: "Забыл закончить" },
  battery: { de: "Akku leer", en: "Battery empty", pl: "Rozładowana bateria", ru: "Разрядилась батарея" }, net: { de: "Kein Netz", en: "No signal", pl: "Brak zasięgu", ru: "Нет сети" }, cover: { de: "Eingesprungen", en: "Covered for someone", pl: "Zastępstwo", ru: "Замена" },
  careNone: { de: "Nicht nötig", en: "Not needed", pl: "Nie trzeba", ru: "Не нужно" }, careFirst: { de: "Erste Hilfe", en: "First aid", pl: "Pierwsza pomoc", ru: "Первая помощь" }, careDoc: { de: "Beim Arzt", en: "At the doctor", pl: "U lekarza", ru: "У врача" }, careHosp: { de: "Im Krankenhaus", en: "In hospital", pl: "W szpitalu", ru: "В больнице" },
  overmorrow: { de: "Übermorgen", en: "In two days", pl: "Pojutrze", ru: "Послезавтра" },
  unterhalt: { de: "Unterhaltsreinigung", en: "Regular cleaning", pl: "Sprzątanie bieżące", ru: "Обычная уборка" }, grund: { de: "Grundreinigung", en: "Deep cleaning", pl: "Sprzątanie gruntowne", ru: "Генеральная уборка" }, glas: { de: "Glasreinigung", en: "Window cleaning", pl: "Mycie okien", ru: "Мытьё окон" },
  treppenhaus: { de: "Treppenhaus", en: "Stairwell", pl: "Klatka schodowa", ru: "Лестница" }, bau: { de: "Bauendreinigung", en: "Post-construction", pl: "Sprzątanie po budowie", ru: "После стройки" }, sonder: { de: "Sonderreinigung", en: "Special cleaning", pl: "Sprzątanie specjalne", ru: "Спецуборка" },
  noRooms: { de: "Keine", en: "None", pl: "Żadne", ru: "Никаких" },
  nobody: { de: "Niemand", en: "Nobody", pl: "Nikt", ru: "Никто" },
};
const w = (k: string, l: Lang) => WORD[k][l] || WORD[k].de;

/* ── Lesen ─────────────────────────────────────────────────────────────── */

/** Objekt: ganzer Name, sonst ein Wort, das nur zu einem Objekt passt („Kita", „Praxis"). */
export function siteIn(text: string, sites: string[]): string | undefined {
  const t = text.toLowerCase();
  const full = [...sites].sort((a, b) => b.length - a.length).find((s) => t.includes(s.toLowerCase()));
  if (full) return full;
  const hit = sites.filter((s) => s.toLowerCase().split(/[\s,.-]+/).some((x) => x.length >= 4 && new RegExp(`(^|[^\\p{L}])${esc(x)}([^\\p{L}]|$)`, "u").test(t)));
  return hit.length === 1 ? hit[0] : undefined;
}

const DAYS: [RegExp, number][] = [
  [/\b(montag|monday|poniedział|понедельник)/, 0], [/\b(dienstag|tuesday|wtorek)|вторник/, 1], [/\b(mittwoch|wednesday|środ)|сред[ау]/, 2], [/\b(donnerstag|thursday|czwart)|четверг/, 3],
  [/\b(freitag|friday|piąt)|пятниц/, 4], [/\b(samstag|sonnabend|saturday|sobot)|суббот/, 5], [/\b(sonntag|sunday|niedziel)|воскресень/, 6],
];

/** Ein Tag aus dem Satz. `past`: ein Wochentag meint den letzten, sonst den nächsten. */
export function dayIn(text: string, now: Date, past: boolean): string | undefined {
  const t = text.toLowerCase(), today = berlin(now);
  if (/vorgestern|two days ago|day before yesterday|przedwczoraj|позавчера/.test(t)) return shift(today, -2);
  if (/gestern|yesterday|wczoraj|вчера/.test(t)) return shift(today, -1);
  if (/übermorgen|day after tomorrow|pojutrze|послезавтра/.test(t)) return shift(today, 2);
  if (/heute|heut |today|tonight|dzisiaj|dziś|сегодня/.test(t)) return today;
  if (/(?:^|[^\p{L}])(?:ab |bis |für )?morgen(?!s)(?:[^\p{L}]|$)/u.test(t.replace(/(guten|am|heute|gestern) morgen/g, "")) || /tomorrow|jutro|завтра/.test(t)) return shift(today, 1);
  const range = extractDateRange(text);
  if (range) {
    // Nachträge liegen zurück: ein Datum, das der Leser ins nächste Jahr legt, meint dieses.
    return past && range.from > today ? `${Number(range.from.slice(0, 4)) - 1}${range.from.slice(4)}` : range.from;
  }
  for (const [re, d] of DAYS) {
    if (!re.test(t)) continue;
    const diff = past ? -(((dow(today) - d + 7) % 7) || 7) : ((d - dow(today) + 7) % 7) || 7;
    return shift(today, diff);
  }
  const only = /(?:am|vom|dem|den|ab|bis)\s+(\d{1,2})\.(?!\d)/.exec(t);
  if (only) {
    const day = Number(only[1]);
    if (day >= 1 && day <= 31) {
      const [y, m, d] = today.split("-").map(Number);
      let mm = m; if (past ? day > d : day < d) mm += past ? -1 : 1;
      const yy = mm < 1 ? y - 1 : mm > 12 ? y + 1 : y;
      return `${yy}-${pad(((mm + 11) % 12) + 1)}-${pad(day)}`;
    }
  }
  return undefined;
}

const HOURS: Record<string, number> = { ein: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12 };
const NUMBERS: Record<string, string> = { ein: "1", eine: "1", einen: "1", einem: "1", zwei: "2", drei: "3", vier: "4", fünf: "5", sechs: "6", sieben: "7", acht: "8", neun: "9", zehn: "10", zwölf: "12" };

/** „halb acht" → 7:30, „viertel nach acht" → 8:15, „acht Uhr" → 8 Uhr, „8 Uhr 30" → 8:30. */
function clockText(text: string): string {
  const h = Object.keys(HOURS).join("|");
  const n = (x: string) => HOURS[x] ?? Number(x);
  return text.toLowerCase()
    .replace(new RegExp(`\\bhalb (${h}|\\d{1,2})\\b`, "g"), (_, x) => `${(n(x) + 11) % 12 || 12}:30`)
    .replace(new RegExp(`\\bviertel nach (${h}|\\d{1,2})\\b`, "g"), (_, x) => `${n(x)}:15`)
    .replace(new RegExp(`\\b(?:viertel vor|dreiviertel) (${h}|\\d{1,2})\\b`, "g"), (_, x) => `${(n(x) + 11) % 12 || 12}:45`)
    .replace(/(\d{1,2}) uhr (\d{2})\b/g, "$1:$2")
    .replace(new RegExp(`\\b(${h})(?= uhr| bis)`, "g"), (_, x) => String(n(x)))
    .replace(new RegExp(`(bis|von|um|ab|gegen) (${h})\\b(?! (?:std|stunde|minute|person))`, "g"), (_, p, x) => `${p} ${n(x)}`);
}
const hm = (h: string, m?: string) => (Number(h) < 24 && Number(m || 0) < 60 ? `${pad(Number(h))}:${pad(Number(m || 0))}` : undefined);

/** Anfang und Ende: „von 8 bis 12:30", „8–12 Uhr", „ab 8 Uhr vier Stunden", oder nur eins davon. */
export function timesIn(raw: string): { start?: string; end?: string } {
  // Ein Datum ist keine Uhrzeit.
  const t = clockText(raw).replace(/\d{1,2}\.\d{1,2}\.(?:\d{2,4})?/g, " ").replace(/\d{1,2}\.\s*(?=januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)/g, " ");
  const T = "(\\d{1,2})(?:[:.](\\d{2}))?";
  const r = new RegExp(`${T}\\s*(?:uhr)?\\s*(?:bis(?: um| gegen)?|–|-|to|until|do|до)\\s*${T}(?!\\s*(?:minuten|min\\b|\\.))`).exec(t);
  if (r) { const start = hm(r[1], r[2]), end = hm(r[3], r[4]); if (start && end) return { start, end }; }
  const from = new RegExp(`(?:ab|von|seit|um|gegen|from|at|od|o|с|в)\\s+${T}(?!\\s*(?:minuten|min\\b|stunden))`).exec(t) || new RegExp(`\\b${T}\\s*uhr`).exec(t);
  const until = new RegExp(`(?:bis(?: um| gegen)?|until|till|do|до)\\s+${T}(?!\\s*(?:minuten|min\\b|\\.))`).exec(t);
  const start = from && (!until || from.index !== until.index) ? hm(from[1], from[2]) : undefined;
  let end = until ? hm(until[1], until[2]) : undefined;
  const span = /(\d{1,2}|ein|eine|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn)(?:[,.](5))?\s*(?:stunden?|std|hours?)/.exec(t);
  if (start && !end && span) {
    const m = Number(start.slice(0, 2)) * 60 + Number(start.slice(3)) + (HOURS[span[1]] ?? (span[1] === "eine" ? 1 : Number(span[1]))) * 60 + (span[2] ? 30 : 0);
    end = `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
  }
  return { start: until && from && from.index > until.index ? undefined : start, end };
}
/** Eine einzelne Uhrzeit als Antwort: „8", „halb acht", „8 Uhr 30", „17:45". */
function oneTime(raw: string): string | undefined { const m = /(\d{1,2})(?:[:.](\d{2}))?/.exec(clockText(` um ${raw} `)); return m ? hm(m[1], m[2]) : undefined; }

function pauseIn(raw: string): number | undefined {
  const t = raw.toLowerCase();
  if (/(ohne|keine) pause|no break|bez przerwy|без (паузы|перерыва)/.test(t)) return 0;
  if (/halbe stunde pause|pause.{0,12}halbe stunde|half an hour/.test(t)) return 30;
  const m = /(\d{1,3})\s*(?:minuten|min\.?)\s*(?:pause|break|przerw|пауз|перерыв)|pause[^.\d]{0,14}(\d{1,3})\s*(?:minuten|min)/.exec(t);
  if (m) return Number(m[1] || m[2]);
  return /(eine|1) stunde pause/.test(t) ? 60 : undefined;
}

function reasonIn(raw: string, l: Lang): string | undefined {
  const t = raw.toLowerCase();
  if (/(beenden|ausstempeln|stoppen|feierabend|ende).{0,18}verge|vergessen.{0,24}(beenden|stoppen|auszu|aufzuhören)|forgot to (stop|end|clock out)/.test(t)) return w("forgotEnd", l);
  if (/verge(ss|ß)|nicht gestartet|forgot|zapomnia|забыл/.test(t)) return w("forgotStart", l);
  if (/akku|batterie|battery|handy (war )?(leer|aus)|bateri|батаре|разряд/.test(t)) return w("battery", l);
  if (/kein (netz|empfang|internet)|no (signal|network)|zasięg|нет сети/.test(t)) return w("net", l);
  if (/eingesprungen|vertret|covered|zastęp|замен/.test(t)) return w("cover", l);
  const why = /\b(?:weil|because|bo|потому что)\s+(.{4,120}?)(?:[.!]|$)/i.exec(raw);
  return why ? cap(tidy(why[1])) : undefined;
}

const ROOMS = "damen-?wc|herren-?wc|gäste-?wc|wc|toiletten?|badezimmer|bad|dusche|sanitärraum|teeküche|küche|flur|gang|treppenhaus|treppe|aufzug|eingang(?:sbereich)?|empfang|wartezimmer|wartebereich|behandlungsraum(?: \\d+)?|büro(?: \\d+)?|besprechungsraum|konferenzraum|umkleide|gruppenraum(?: \\d+)?|turnhalle|keller|lager|abstellraum|garage|terrasse|balkon|zimmer \\d+|raum \\d+|kitchen|bathroom|hallway|lobby|office";
function roomIn(raw: string, sites: string[]): string | undefined {
  const m = new RegExp(`(?:^|[^\\p{L}])(${ROOMS})(?=[^\\p{L}]|$)`, "iu").exec(sites.reduce((x, s) => x.replace(new RegExp(esc(s), "ig"), " "), raw));
  return m ? (/^(damen|herren|gäste)?-?wc$/i.test(m[1]) ? m[1].replace(/wc/i, "WC").replace(/^./, (c) => c.toUpperCase()) : cap(m[1])) : undefined;
}

const UNIT = "stück|packungen|packung|pack|kartons?|kisten?|flaschen?|rollen?|kanister|liter|tüten?|beutel|säcke|sack|dosen?|paar|eimer|boxen|box|pieces|bottles?|rolls?|boxes|butel(?:ka|ki|ek)|rolk[ai]";
/** Positionen einer Bestellung: „zwei Flaschen Glasreiniger, 5 Rollen Müllbeutel und Mopps". */
export function itemsIn(raw: string, sites: string[]): { label: string; qty: string }[] {
  let t = raw;
  for (const s of sites) t = t.replace(new RegExp(`\\s*(?:für|in|im|bei|beim)?\\s*(?:die|das|den|der|dem)?\\s*${esc(s)}`, "ig"), " ");
  t = t.replace(/\b(bitte|dringend|eilig|schnell|sofort|heute noch|noch|wieder|nachbestellen|bestellen|bestell(?:e)?|besorgen|mir|uns|neue[nsr]?|please|order|urgent(?:ly)?)\b/gi, " ")
    .replace(/\b(ich|wir) (brauche?n?|benötigen?|hätten? gerne?|möchten?)\b|\b(brauche?n?|benötigen?|bräuchten?) (ich|wir)\b|\bes (fehlt|fehlen)\b|\b(we|i) need\b|\bpotrzebujemy\b|\bpotrzebuję\b|\bнужн[оыа]\b|\bдля\b/gi, " ")
    .replace(/\b(ist|sind) (leer|alle|aus)\b/gi, " ")
    .replace(/\b(für|in|im|bei) (die|das|den|der|dem)?\s*(praxis|büro|kita|objekt|hotel|schule)\b/gi, " ");
  return t.split(/,|;|\+|\s(?:und|sowie|and|oraz|i|и)\s|\.\s|\.$/i).map(tidy).filter((x) => /\p{L}{3}/u.test(x)).slice(0, 20).map((x) => {
    const m = new RegExp(`^(\\d{1,4}|${Object.keys(NUMBERS).join("|")})\\s*(?:x\\s*)?(?:(${UNIT})\\s+)?(.+)$`, "iu").exec(x);
    if (m) return { label: cap(tidy(m[3])), qty: [NUMBERS[m[1].toLowerCase()] || m[1], m[2] ? cap(m[2]) : ""].filter(Boolean).join(" ") };
    const u = new RegExp(`^(${UNIT})\\s+(.+)$`, "iu").exec(x);
    return u ? { label: cap(tidy(u[2])), qty: `1 ${cap(u[1])}` } : { label: cap(x.replace(/^(der|die|das|den|ein|eine|einen)\s+/i, "")), qty: "" };
  });
}

function rangeIn(raw: string, now: Date): { from?: string; to?: string } {
  const r = extractDateRange(raw);
  if (r && r.to !== r.from) return r;
  const parts = raw.split(/\b(?:bis(?: einschließlich)?|until|do|до)\b/i);
  const from = dayIn(parts[0], now, false);
  if (parts.length > 1) {
    const to = dayIn(parts.slice(1).join(" "), now, false);
    if (to) {
      const start = from || (/ab|heute|seit/.test(parts[0].toLowerCase()) ? berlin(now) : berlin(now));
      return { from: start, to: to < start ? shift(to, 7) : to };
    }
  }
  const span = /(\d{1,2}|einen?|zwei|drei|vier|fünf|sechs|sieben|zehn)\s*(tage?|wochen?|days?|weeks?)/i.exec(raw);
  if (from && span) {
    const n = Number(NUMBERS[span[1].toLowerCase()] || span[1]) || 1;
    return { from, to: shift(from, (/woche|week/i.test(span[2]) ? n * 7 : n) - 1) };
  }
  if (/(ganze|nächste) woche/i.test(raw) && !from) { const mo = shift(berlin(now), 7 - dow(berlin(now))); return { from: mo, to: shift(mo, 4) }; }
  return { from };
}

/* ── Themen ────────────────────────────────────────────────────────────── */

/** Art der Arbeit im Marktplatz, dieselben Kennungen wie in lib/market-data (GIG_KINDS). */
export const JOB_KINDS = ["unterhalt", "grund", "glas", "treppenhaus", "bau", "sonder"] as const;
function jobKindIn(t: string): string | undefined {
  if (/treppen(haus|reinigung)|stairwell|klatk|лестниц/.test(t)) return "treppenhaus";
  if (/fenster|glas(?!reiniger)|scheiben|window|okien|okna|окн/.test(t)) return "glas";
  if (/bauend|baustelle|bau(rein|schluss)|nach dem (um)?bau|construction|budow|стройк/.test(t)) return "bau";
  if (/grundrein|gründlich|deep clean|gruntown|генеральн/.test(t)) return "grund";
  if (/sonderrein|teppich|polster|fassade|graffiti|schimmel|winterdienst|special|specjal|спецуборк/.test(t)) return "sonder";
  if (/unterhalt|normale? reinigung|büro(s)? (putzen|reinigen)|regular clean|bieżąc|обычн/.test(t)) return "unterhalt";
  return undefined;
}
function peopleIn(t: string): number | undefined {
  const m = /(\d{1,2}|einen?|eine|zwei|drei|vier|fünf|sechs)\s*(?:leute|personen|person|mann|frauen|kräfte|kraft|helfer(?:innen)?|reiniger(?:innen)?|reinigungskräfte|reinigungskraft|mitarbeiter(?:innen)?|people|person|os[óo]b|человек)/.exec(t);
  const n = m ? Number(NUMBERS[m[1]] || m[1]) : /\b(jemanden|jemand|someone|somebody|kogoś|кого-то|кто-то)\b/.test(t) ? 1 : NaN;
  return n >= 1 && n <= 20 ? n : undefined;
}
/** Geld: „22 Euro die Stunde", „für 25 €", „pauschal 120 Euro". Nur mit Währung oder Stundenwort, eine Uhrzeit ist kein Lohn. */
function payIn(t: string): { amount?: number; payType?: "stunde" | "fest" } {
  const m = /(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:€|euro|eur\b|zł|евро)/.exec(t) || /(?:zahle?n?|lohn|stundensatz|für)\s+(\d{2,5}(?:[.,]\d{1,2})?)\s*(?:die|pro|je|per)\s*stunde/.exec(t);
  if (!m) return {};
  return { amount: Number(m[1].replace(",", ".")), payType: /pauschal|festpreis|insgesamt|gesamt|fixed|ryczałt|фикс/.test(t) ? "fest" : "stunde" };
}

const has = (f: Fields, k: string) => f[k] !== undefined && f[k] !== null && f[k] !== "" && !(Array.isArray(f[k]) && !(f[k] as unknown[]).length);

/** Text ohne die Namen der Objekte: „Glashaus" soll keine Glasreinigung werden. */
const sitesOut = (t: string, sites: string[]) => sites.reduce((x, s) => x.replace(new RegExp(esc(s.toLowerCase()), "g"), " "), t);

/** Wer aus dem Team gemeint ist: voller Name oder Vorname als ganzes Wort. Nennt der Satz zwei Leute, bleibt es offen. */
export function personIn(text: string, people: string[]): string | undefined {
  const low = ` ${text.toLowerCase().replace(/[.,!?;:]/g, " ")} `;
  const hit = people.filter((p) => { const n = p.trim().toLowerCase(); if (!n) return false; const first = n.split(/\s+/)[0]; return low.includes(` ${n} `) || (first.length >= 3 && low.includes(` ${first} `)); });
  return hit.length === 1 ? hit[0] : undefined;
}

function read(topic: Topic, text: string, c: Ctx, now: Date): Fields {
  if (topic === "objekt") {
    // Ein erster freier Satz wie „Praxis Sommer, Hauptstraße 5, Landshut": vorne der Name, dahinter die Adresse.
    const [head, ...rest] = text.split(",");
    const address = tidy(rest.join(","));
    const named = nameIn(tidy(head));
    return { name: named.name, address: /\d/.test(address) ? address : undefined, ...(named.guess ? { nameGuess: true } : {}) };
  }
  const site = siteIn(text, c.sites);
  if (topic === "unfall") return readIncident(text, c.sites, now).draft as Fields;
  if (topic === "einsatz") {
    const { start, end } = timesIn(text);
    const day = dayIn(text, now, false);
    return { who: personIn(text, c.people || []), date: day && day >= berlin(now) ? day : undefined, startTime: start, endTime: end, siteName: site };
  }
  if (topic === "nachtrag") {
    const { start, end } = timesIn(text);
    return { date: dayIn(text, now, true), startTime: start, endTime: end, breakMinutes: pauseIn(text), siteName: site, reason: reasonIn(text, c.lang) };
  }
  if (topic === "abwesenheit") {
    const t = text.toLowerCase();
    const kind = /krank|sick|\bill\b|chor|болен|болею|больнич/.test(t) ? "krank" : /urlaub|frei nehmen|vacation|holiday|urlop|отпуск/.test(t) ? "urlaub" : /frei|termin|arzt|umzug|beerdigung|hochzeit|amt|day off|appointment|wolne|выходной/.test(t) ? "sonstiges" : undefined;
    const why = /\b(?:wegen|weil|because of|because)\s+(.{3,120}?)(?:[.!]|$)/i.exec(text) || (kind === "sonstiges" ? /\b(umzug|hochzeit|beerdigung|arzttermin|termin beim amt|prüfung)\b/i.exec(text) : null);
    return { kind, ...rangeIn(text, now), note: kind !== "krank" && why ? cap(tidy(why[1])) : undefined };
  }
  if (topic === "auftrag") {
    const t = text.toLowerCase(), { start, end } = timesIn(text);
    const extra = /(?:bitte beachten|wichtig|achtung|hinweis|schlüssel|zugang)[:\s].{3,200}/i.exec(text);
    const day = dayIn(text, now, false);
    return { siteName: site, date: day && day >= berlin(now) ? day : undefined, startTime: start, endTime: end, kind: jobKindIn(sitesOut(t, c.sites)), spots: peopleIn(t), ...payIn(t), note: extra && tidy(extra[0]).length >= RESULT_MIN ? cap(tidy(extra[0])) : undefined };
  }
  if (topic === "beanstandung") return { siteName: site, room: roomIn(text, c.sites), text: cap(tidy(text)) };
  if (topic === "formular") {
    // Aus dem freien Satz nur, was eindeutig ist: eine genannte Auswahl, eine Zahl direkt beim Namen des Feldes. Den Rest fragt Nello.
    const out: Fields = {}, low = text.toLowerCase();
    for (const f of c.form || []) {
      if (f.type === "select") { const hit = (f.options || []).filter((o) => new RegExp(`(^|[^\\p{L}])${esc(o.toLowerCase())}([^\\p{L}]|$)`, "u").test(low)); if (hit.length === 1) out[f.id] = hit[0]; }
      if (f.type === "number") { const m = new RegExp(`${esc(f.label.toLowerCase())}\\D{0,12}(\\d+(?:[.,]\\d+)?)|(\\d+(?:[.,]\\d+)?)\\s*${esc(f.label.toLowerCase())}`).exec(low); if (m) out[f.id] = (m[1] || m[2]).replace(",", "."); }
    }
    return out;
  }
  const items = itemsIn(text, c.sites);
  return { siteName: site, items: items.length ? items : undefined, urgent: /dringend|eilt|eilig|sofort|heute noch|urgent|asap|pilne|срочно/i.test(text) || undefined };
}

/* ── Neues Objekt ──────────────────────────────────────────────────────── */

/** Art des Objekts, dieselben Kennungen wie SiteIconKind in der App. Reihenfolge zählt: „Zahnarztpraxis" ist eine Praxis. */
const SITE_KINDS: [string, RegExp, Q?][] = [
  ["praxis", /praxis|arzt|zahn|physio|therap|surgery|gabinet|врач|стоматолог/, { de: "Praxis", en: "Practice", pl: "Gabinet", ru: "Кабинет" }],
  ["klinik", /klinik|krankenhaus|pflege|senioren|clinic|hospital|szpital|больниц/],
  ["fitness", /fitness|gym|sport|siłown|спортзал|фитнес/],
  ["schule", /schule|akademie|gymnasium|school|szkoł|школ/, { de: "Schule", en: "School", pl: "Szkoła", ru: "Школа" }],
  ["kita", /kita|kindergarten|krippe|\bhort\b|nursery|przedszkol|детский сад/, { de: "Kita", en: "Daycare", pl: "Przedszkole", ru: "Детский сад" }],
  ["hotel", /hotel|pension|gästehaus|hostel|отел|гостиниц/, { de: "Hotel", en: "Hotel", pl: "Hotel", ru: "Отель" }],
  ["gastro", /restaurant|café|cafe|gasthof|bistro|bäckerei|kantine|gastro|restaurac|ресторан|кафе/, { de: "Gastro", en: "Food", pl: "Gastronomia", ru: "Общепит" }],
  ["bank", /\bbank\b|sparkasse|банк/],
  ["auto", /autohaus|car dealer|автосалон/],
  ["werkstatt", /werkstatt|workshop|warsztat|мастерск/],
  ["kirche", /kirche|rathaus|amt\b|öffentlich|church|kościół|церковь/],
  ["treppenhaus", /treppe|stairwell|klatk|лестниц|подъезд/, { de: "Treppenhaus", en: "Stairwell", pl: "Klatka schodowa", ru: "Лестница" }],
  ["laden", /laden|shop|markt|boutique|store|apotheke|sklep|магазин/, { de: "Laden", en: "Shop", pl: "Sklep", ru: "Магазин" }],
  ["lager", /lager|halle|logistik|cargo|warehouse|magazyn|склад/],
  ["buero", /büro|buero|kanzlei|office|agentur|biur|офис/, { de: "Büro", en: "Office", pl: "Biuro", ru: "Офис" }],
  ["wohnen", /wohn|haus|apartment|flat|mieszkan|квартир|дом/, { de: "Wohnen", en: "Home", pl: "Mieszkanie", ru: "Жильё" }],
  ["sonst", /sonstig|anderes|other|inne|другое/, { de: "Sonstiges", en: "Other", pl: "Inne", ru: "Другое" }],
];
const siteKindOf = (t: string) => { const low = t.toLowerCase().trim(); return SITE_KINDS.find(([id]) => id === low)?.[0] ?? SITE_KINDS.find(([, re, label]) => (label && Object.values(label).some((x) => x.toLowerCase() === low)) || re.test(low))?.[0]; };

const SERVICE_WORDS: Record<string, RegExp> = {
  unterhalt: /unterhalt|regelmäßig|regular|bieżąc|обычн/, grund: /grund|deep|gruntown|генеральн/, fenster: /fenster|glas(?!reiniger)|scheiben|window|okien|окн/,
  treppenhaus: /treppe|stair|klatk|лестниц/, sanitaer: /sanitär|sanitaer|\bwc\b|toilet|dusche|туалет/, praxis: /praxis|hygiene|desinf/, kueche: /küche|gastro|kitchen|kuchni|кухн/,
  teppich: /teppich|polster|carpet|dywan|ковр/, bau: /\bbau|construction|budow|стройк/, fassade: /fassade|photovoltaik|solar/, aussen: /außen|winterdienst|schnee|outdoor/, sonder: /sonderrein|special|specjal|спецуборк/,
};
const NOTHING = /^(nein|keine?r?s?|niemand|nichts|no|nope|none|nobody|nie|nikt|нет|никто|никаких)(?:[^\p{L}]|$)/u;

/** E-Mail-Adressen, auch diktiert („anna at beispiel punkt de"). */
function mailsIn(raw: string): string[] {
  const t = raw.toLowerCase().replace(/\s+(?:at|ät|\(at\))\s+/g, "@").replace(/\s+(?:punkt|dot|kropka|точка)\s+/g, ".");
  return [...new Set(t.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) || [])].slice(0, 10);
}

/** Der Name aus einem gesprochenen Satz: „Das Projekt heißt 38 Tage" → „38 Tage". `guess`: Nello hat ihn herausgelesen und fragt nach
 *  (Stefan, 30.12.2026, 20:18). */
export function nameIn(t: string): { name: string | undefined; guess: boolean } {
  const clean = (x: string) => cap(tidy(x.replace(/^[\s:,„“"']+|[\s.!„“"']+$/g, ""))).slice(0, 80) || undefined;
  const said = /\b(?:heißt|heisst|nennt sich|namens|lautet|genannt|nennen wir|nenn es|nenne es|is called|named|call it|nazywa się|называется)\s+(.+)$/i.exec(t)
    || /^(?:der |the )?name(?: ist| is|:)\s+(.+)$/i.exec(t)
    || /^(?:ein |das )?(?:neues? )?(?:objekt|projekt|gebäude|site|project)\s*[:,]\s*(.+)$/i.exec(t);
  if (said) return { name: clean(said[1]), guess: true };
  return { name: clean(t), guess: false };
}

/** Antwort beim neuen Objekt. „keine" steht als Wort im Feld, damit die Frage als beantwortet gilt. */
function siteAnswer(field: string, t: string): unknown {
  const low = t.toLowerCase();
  if (field === "name") return nameIn(t).name;
  if (field === "kind") return siteKindOf(t) ?? "sonst";
  if (field === "address") return tidy(t).replace(/[.!]$/, "").slice(0, 200) || undefined;
  if (field === "services") { const hit = SERVICES.filter((s) => low === s.id || low.includes(s.name.toLowerCase()) || SERVICE_WORDS[s.id]?.test(low)).map((s) => s.id); return hit.length ? hit : undefined; }
  if (field === "rooms") {
    if (NOTHING.test(low)) return "keine";
    const list = t.split(/,|;|\n|\s(?:und|sowie|and|oraz|i|и)\s|\.\s/i).map((x) => cap(tidy(x).replace(/[.!]$/, "").replace(/^(der|die|das|den|ein|eine|einen)\s+/i, "")).slice(0, 60)).filter((x) => /\p{L}{2}/u.test(x)).slice(0, 20);
    return list.length ? list : undefined;
  }
  if (field === "team") { if (NOTHING.test(low)) return "keine"; const m = mailsIn(t); return m.length ? m : undefined; }
  return undefined;
}

/** Antwort auf eine gestellte Frage: das Feld ist bekannt, also zählt auch ein kurzes „um 8" oder „Kerstin". */
function answer(field: string, text: string, c: Ctx, now: Date, have: Fields, topic?: Topic): unknown {
  const t = text.trim(), low = t.toLowerCase();
  const own = c.form?.find((f) => f.id === field);
  if (own) {
    if (own.type === "checkbox") return /^(ja|yes|tak|да|ok|erledigt|passt|true)\b/.test(low) ? true : /^(nein|no|nie|нет|false)\b/.test(low) ? false : undefined;
    if (own.type === "select") return (own.options || []).find((o) => low.includes(o.toLowerCase()));
    if (own.type === "number") return /\d+(?:[.,]\d+)?/.exec(low.replace(/\b(null|ein|eine|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwölf)\b/g, (x) => (x === "null" ? "0" : x === "eins" ? "1" : NUMBERS[x] || x)))?.[0].replace(",", ".");
    return cap(tidy(t)).slice(0, 1000) || undefined;
  }
  if (topic === "objekt") return siteAnswer(field, t);
  const no = /^(nein|keine?r?s?|niemand|nichts|no|nope|none|nobody|nie|nikt|нет|никто)\b/.test(low);
  if (topic === "einsatz") {
    if (field === "who") return personIn(t, c.people || []);
    if (field === "date") { const d = dayIn(t, now, false) || (/^\d{1,2}\.?$/.test(low) ? dayIn(`am ${low.replace(".", "")}.`, now, false) : undefined); return d && d >= berlin(now) ? d : undefined; }
  }
  if (topic === "auftrag") {
    const num = (x: string) => { const n = /\d{1,5}(?:[.,]\d{1,2})?/.exec(x.replace(/\b(ein|eine|einen|einem|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwölf)\b/g, (y) => NUMBERS[y] || y)); return n ? Number(n[0].replace(",", ".")) : undefined; };
    if (field === "date") { const d = dayIn(t, now, false) || (/^\d{1,2}\.?$/.test(low) ? dayIn(`am ${low.replace(".", "")}.`, now, false) : undefined); return d && d >= berlin(now) ? d : undefined; }
    if (field === "kind") return (JOB_KINDS as readonly string[]).includes(low) ? low : jobKindIn(low);
    if (field === "spots") { const n = peopleIn(low) ?? num(low); return n && n >= 1 && n <= 20 ? Math.round(n) : undefined; }
    if (field === "amount") { const n = payIn(low).amount ?? num(low); return n && n >= 15 && n <= 20_000 ? n : undefined; }
    // „nichts" ist eine Antwort, „Keine Haustiere reinlassen" dagegen eine Notiz: nur die nackte Verneinung zählt.
    if (field === "note" && /^(nein|nö|nichts|nichts besonderes|nothing|no|none|nie|nic|нет|ничего)[.!]?$/u.test(low)) return ({ de: "Nichts Besonderes", en: "Nothing special", pl: "Nic szczególnego", ru: "Ничего особенного" } as Record<string, string>)[c.lang] || "Nichts Besonderes";
    if (field === "note") return tidy(t).length >= RESULT_MIN ? cap(tidy(t)).slice(0, 600) : undefined;
  }
  switch (field) {
    case "siteName": return siteIn(t, c.sites);
    case "date": return dayIn(t, now, true) || (/^(\d{1,2})\.?$/.test(low) ? dayIn(`am ${low.replace(".", "")}.`, now, true) : undefined);
    case "from": return dayIn(t, now, false);
    case "to": return /nur|ein(en)? tag|just|tylko|только/.test(low) ? have.from : dayIn(t, now, false) || (/^\d{1,2}\.?$/.test(low) ? dayIn(`bis ${low.replace(".", "")}.`, now, false) : undefined);
    case "startTime": return timesIn(t).start || oneTime(t);
    case "endTime": return timesIn(t).end || oneTime(t);
    case "breakMinutes": { if (no || low === "ohne" || low === w("none", c.lang).toLowerCase()) return 0; const p = pauseIn(t); if (p !== undefined) return p; if (/halbe/.test(low)) return 30; if (/stunde|hour/.test(low)) return 60; const n = /\d{1,3}/.exec(low); return n ? Number(n[0]) : undefined; }
    case "reason": {
      // Ein angetippter Vorschlag bleibt, wie er ist: „Забыл закончить" wurde sonst zu „Забыл начать".
      const chip = REASONS.flatMap((k) => Object.values(WORD[k])).find((x) => x.toLowerCase() === low);
      if (chip) return chip;
      // Kurz und erkannt wird zum üblichen Wort. Ein ausführlicher Grund bleibt so stehen, wie er getippt wurde.
      const usual = reasonIn(t, c.lang);
      return usual && low.split(/\s+/).length <= 5 ? usual : cap(tidy(t)).slice(0, 200) || undefined;
    }
    case "kind": return ["urlaub", "krank", "sonstiges"].includes(low) ? low : (read("abwesenheit", t, c, now).kind ?? "sonstiges");
    case "items": { const i = itemsIn(t, c.sites); return i.length ? i : undefined; }
    case "care": return ["keine", "erstehilfe", "arzt", "krankenhaus"].includes(low) ? low : no ? "keine" : readIncident(t, c.sites, now).draft.care;
    case "witnesses": return no || /niemand|allein/.test(low) ? w("nobody", c.lang) : cap(tidy(t.replace(/^(ja|yes|tak|да)[,.]?\s*/i, ""))).slice(0, 300) || undefined;
    default: return cap(tidy(t)).slice(0, 300) || undefined;
  }
}

const REASONS = ["forgotStart", "forgotEnd", "battery", "net", "cover"] as const;

/** Reihenfolge der Fragen. Was nicht zwingend ist, wird nur einmal gefragt (`skipped`). */
function gaps(topic: Topic, f: Fields, sites: string[], form?: FormSpec[], rooms = true): string[] {
  if (topic === "formular") return (form || []).map((x) => x.id);
  if (topic === "objekt") return ["name", ...(f.nameGuess === true ? ["nameSure"] : []), "kind", "address", "services", ...(rooms ? ["rooms"] : []), "team"];
  const site = sites.length ? ["siteName"] : [];
  if (topic === "nachtrag") {
    const mins = (x: unknown) => Number(String(x).slice(0, 2)) * 60 + Number(String(x).slice(3));
    const long = has(f, "startTime") && has(f, "endTime") && ((mins(f.endTime) - mins(f.startTime) + 1440) % 1440) > 360;
    return ["date", "startTime", "endTime", ...site, ...(long ? ["breakMinutes"] : []), "reason"];
  }
  if (topic === "auftrag") return [...site, "date", "startTime", "endTime", "kind", "spots", "amount", "note"];
  if (topic === "einsatz") return ["who", "date", "startTime", "endTime", ...site];
  if (topic === "abwesenheit") return ["kind", "from", "to"];
  if (topic === "beanstandung") return ["text", ...site, "room"];
  if (topic === "material") return ["items", ...site];
  return [...(f.kind === "wegeunfall" ? [] : site), "place", ...(f.kind === "beinahe" ? [] : ["injury", "care"]), "witnesses"];
}

function options(topic: Topic, field: string, c: Ctx, f?: Fields): Ask["options"] {
  const l = c.lang, o = (k: string, value: string) => ({ label: w(k, l), value });
  if (topic === "einsatz") {
    if (field === "who") return (c.people || []).slice(0, 8).map((p) => ({ label: p.split(/\s+/)[0], value: p }));
    if (field === "date") return [o("today", "heute"), o("tomorrow", "morgen"), o("overmorrow", "übermorgen")];
    if (field === "startTime") return ["06:00", "08:00", "14:00", "17:00"].map((x) => ({ label: x, value: x }));
    if (field === "endTime") { const m = Number(String(f?.startTime || "08:00").slice(0, 2)) * 60 + Number(String(f?.startTime || "08:00").slice(3)); return [2, 3, 4, 6, 8].map((h) => { const x = (m + h * 60) % 1440, t = `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; return { label: t, value: t }; }); }
  }
  if (topic === "auftrag") {
    if (field === "date") return [o("today", "heute"), o("tomorrow", "morgen"), o("overmorrow", "übermorgen")];
    if (field === "startTime") return ["06:00", "08:00", "13:00", "17:00"].map((x) => ({ label: x, value: x }));
    if (field === "endTime") { const m = Number(String(f?.startTime || "08:00").slice(0, 2)) * 60 + Number(String(f?.startTime || "08:00").slice(3)); return [2, 3, 4, 6, 8].map((h) => { const x = (m + h * 60) % 1440, t = `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; return { label: t, value: t }; }); }
    if (field === "kind") return JOB_KINDS.map((k) => o(k, k));
    if (field === "spots") return ["1", "2", "3", "4"].map((x) => ({ label: x, value: x }));
    if (field === "amount") { const m = (x: unknown) => Number(String(x || "").slice(0, 2)) * 60 + Number(String(x || "").slice(3)), h = ((m(f?.endTime) - m(f?.startTime) + 1440) % 1440 || 180) / 60; return [24, 28, 32].map((r) => { const x = String(Math.ceil((r * h) / 5) * 5); return { label: `${x} €`, value: x }; }); }
  }
  if (field === "siteName") return c.sites.slice(0, 8).map((s) => ({ label: s, value: s }));
  if (field === "date") return [o("today", "heute"), o("yesterday", "gestern"), o("before", "vorgestern")];
  if (field === "from") return [o("today", "heute"), o("tomorrow", "morgen")];
  if (field === "to") return [o("one", "nur der tag")];
  if (field === "breakMinutes") return [o("none", "ohne"), { label: "15 Min.", value: "15" }, { label: "30 Min.", value: "30" }, { label: "45 Min.", value: "45" }];
  if (topic === "objekt") {
    if (field === "kind") {
      const guess = siteKindOf(String(f?.name || ""));
      return [...SITE_KINDS].sort((a, b) => Number(b[0] === guess) - Number(a[0] === guess)).filter(([id, , label]) => label || id === guess).map(([id, , label]) => ({ label: label?.[l] ?? cap(id), value: id }));
    }
    if (field === "services") return SERVICES.map((s) => ({ label: s.name, value: s.id }));
    if (field === "rooms") return [o("noRooms", "keine")];
    if (field === "team") return [o("nobody", "niemand")];
    return undefined;
  }
  if (field === "reason") return REASONS.map((k) => o(k, w(k, l)));
  if (field === "kind") return [o("urlaub", "urlaub"), o("krank", "krank"), o("sonstiges", "sonstiges")];
  if (field === "care") return [o("careNone", "keine"), o("careFirst", "erstehilfe"), o("careDoc", "arzt"), o("careHosp", "krankenhaus")];
  if (field === "witnesses") return [o("nobody", "niemand")];
  return undefined;
}

/**
 * Ein Schritt im Gespräch: Text lesen, mit dem Bekannten zusammenlegen, die nächste Frage stellen.
 * `asked` ist die Frage von eben, `skipped` das, was die Person nicht beantworten wollte.
 */
export function fillForm(topic: Topic, text: string, c: Ctx, step: { have?: Fields; asked?: string; skipped?: string[] } = {}): Filled {
  const now = c.now || new Date();
  const fields: Fields = { ...(step.have || {}) };
  const got = text.trim() ? read(topic, text, c, now) : {};
  if (topic === "objekt" && step.asked === "nameSure" && text.trim()) {
    // Stimmt der Name? Ja: weiter. Nein: noch einmal fragen. Alles andere ist der richtige Name.
    const low = text.trim().toLowerCase().replace(/[.!]+$/, "");
    if (/^(ja|jep|genau|stimmt|richtig|passt|korrekt|yes|correct|right|tak|да)\b/.test(low)) fields.nameSure = "ja";
    else if (/^(nein|ne|nö|falsch|stimmt nicht|anders|no|wrong|nie|нет)$/.test(low)) { fields.nameAgain = true; delete fields.nameGuess; delete fields.nameSure; }
    else { fields.name = nameIn(text.trim()).name; fields.nameSure = "ja"; }
  } else if (step.asked && text.trim()) {
    // „Praxis Sommer, Hauptstraße 5" auf die Frage nach dem Namen: Name und Adresse.
    const both = topic === "objekt" && step.asked === "name" && Boolean(got.address);
    const v = both ? got.name : answer(step.asked, text, c, now, fields, topic);
    if (v !== undefined) fields[step.asked] = v;
    if (topic === "objekt" && step.asked === "name" && v !== undefined) delete fields.nameAgain;
    if (topic === "objekt" && step.asked === "name" && (got.nameGuess || nameIn(text.split(",")[0]).guess)) { fields.nameGuess = true; delete fields.nameSure; }
    // Gefragt war nach dem ganzen Auftrag: eine nackte Zahl ist der Festpreis.
    if (topic === "auftrag" && step.asked === "amount" && v !== undefined) fields.payType = /stunde|\/ ?h\b|std|hour|godzin|час/i.test(text) ? "stunde" : "fest";
    // Mehr gesagt als gefragt: was sonst noch drinsteht, gilt auch, überschreibt aber nichts und nie die freien Texte.
    for (const [k, x] of Object.entries(got)) if (x !== undefined && !has(fields, k) && !["text", "description", "kind", "severity", "items"].includes(k)) fields[k] = x;
  } else for (const [k, x] of Object.entries(got)) if (x !== undefined && x !== "") fields[k] = x;
  if (topic === "abwesenheit" && has(fields, "to") && has(fields, "from") && String(fields.to) < String(fields.from)) fields.to = shift(String(fields.to), 7) >= String(fields.from) ? shift(String(fields.to), 7) : fields.from;
  const rest = gaps(topic, fields, c.sites, c.form, c.rooms !== false).filter((k) => !has(fields, k) && !(step.skipped || []).includes(k));
  // Der Name stimmte nicht: die App kennt den alten noch, deshalb wird hier ausdrücklich neu gefragt.
  const open = topic === "objekt" && fields.nameAgain === true ? ["name", ...rest.filter((k) => k !== "name")] : rest;
  const next = open[0];
  const own = next ? c.form?.find((f) => f.id === next) : undefined;
  if (own) {
    const yes: Q = { de: "Ja", en: "Yes", pl: "Tak", ru: "Да" }, no: Q = { de: "Nein", en: "No", pl: "Nie", ru: "Нет" };
    const opts = own.type === "checkbox" ? [{ label: yes[c.lang], value: "ja" }, { label: no[c.lang], value: "nein" }] : own.type === "select" ? (own.options || []).map((o) => ({ label: o, value: o })) : undefined;
    return { fields, left: open.length, ask: { field: own.id, question: own.label, options: opts } };
  }
  if (topic === "objekt" && next === "nameSure") {
    const q: Q = { de: `Ich habe „${fields.name}“ als Namen verstanden. Stimmt das?`, en: `I understood the name as “${fields.name}”. Is that right?`, pl: `Zrozumiałem nazwę „${fields.name}”. Zgadza się?`, ru: `Я понял название как «${fields.name}». Верно?` };
    const yes: Q = { de: "Ja", en: "Yes", pl: "Tak", ru: "Да" }, no: Q = { de: "Nein", en: "No", pl: "Nie", ru: "Нет" };
    return { fields, left: open.length, ask: { field: "nameSure", question: q[c.lang] || q.de, options: [{ label: yes[c.lang] || yes.de, value: "ja" }, { label: no[c.lang] || no.de, value: "nein" }] } };
  }
  return { fields, left: open.length, ask: next ? { field: next, question: (ASK[`${topic}.${next}`] || ASK[next])[c.lang] || (ASK[`${topic}.${next}`] || ASK[next]).de, options: options(topic, next, c, fields) } : null };
}
