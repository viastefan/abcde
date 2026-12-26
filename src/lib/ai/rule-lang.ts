/**
 * Regel-Modus in allen vier Sprachen (26.12.2026): Fragen, die Nello ohne Sprachmodell aus den eigenen Daten
 * beantwortet, dazu die Übersetzung kurzer Befehle ins Deutsche, damit `parseRules` sie versteht.
 * Jeder Vorschlag, den die Apps zum Antippen anbieten, muss hier erkannt werden (`scripts/nello-check.mjs`).
 */
import type { Lang } from "../i18n/core";

export type Ask = "who" | "week" | "late" | "next" | "todo" | "hours" | "tasks";

const ASK: [Ask, RegExp][] = [
  // Reihenfolge zählt: das Genauere zuerst.
  ["late", /überfällig|overdue|zaległ|просроч/],
  ["next", /nächste[rn]? (schicht|einsatz|termin)|next shift|when do i work|następn\S* zmian|следующ\S* смен/],
  ["hours", /wie ?viele stunden|meine stunden|how many hours|ile (mam )?godzin|сколько\s.*час/],
  ["who", /^wer\b.*\b(arbeitet|ist|hat)\b.*(heute|morgen|\d{1,2}\.\d{1,2}\.)|^wer arbeitet|^who\b.*\bwork|^kto\b.*pracuje|^кто\s.*работает/],
  ["week", /(woche.*offen|offen.*woche)|(open.*week|week.*open)|(otwart\S*.*tygodni|tygodni\S*.*otwart)|(открыт\S*.*недел|недел\S*.*открыт)/],
  ["todo", /(muss|soll) ich (heute )?.*(erledigen|machen|tun)|was steht (heute )?an\b|what do i have to do|what should i do today|co mam (dziś|dzisiaj) (z)?robić|что мне (нужно|надо) сделать/],
  ["tasks", /(offene|offen)\b.*aufgaben|aufgaben.*offen|open tasks|tasks.*open|otwarte zadania|zadania.*otwarte|открыт\S* задач|задач\S*.*открыт/],
];

/** Welche Frage gemeint ist, sonst null (dann ist es ein Befehl oder etwas Freies). */
export function askIntent(text: string): Ask | null {
  const t = text.toLowerCase().trim();
  // „Neue Aufgabe …" ist ein Befehl, auch wenn „offen" darin vorkommt.
  if (/^(neue|new|nowe|новая)\b|^новая\s/.test(t) || t.includes(":")) return null;
  return ASK.find(([, re]) => re.test(t))?.[0] ?? null;
}

const WORDS: [RegExp, string][] = [
  [/^\s*(new task|add (a )?task|create (a )?task|nowe zadanie|dodaj zadanie|новая задача|добавь задачу)(?=[\s:,]|$)/i, "Neue Aufgabe"],
  [/^\s*(new site|add (a )?site|nowy obiekt|новый объект)(?=[\s:,]|$)/i, "Neues Objekt"],
  [/^\s*(note (to|for|at)|notatka (dla|do)|заметка (для|к))(?=\s)/i, "Notiz an"],
  [/^\s*(note|notatka|заметка)(?=\s*:)/i, "Notiz"],
  [/^\s*(damage|szkoda|повреждение)(?=[\s:])/i, "Schaden"],
  [/^\s*(tell|write( to)?|message( to)?) (the )?team(?=[\s:])/i, "Schreib dem Team"],
  [/^\s*(napisz do zespołu|напиши команде)(?=[\s:])/i, "Schreib dem Team"],
  [/(^|\s)(day after tomorrow|pojutrze|послезавтра)(?=[\s:,.!]|$)/i, "$1übermorgen"],
  [/(^|\s)((for )?tomorrow|(na )?jutro|(на )?завтра)(?=[\s:,.!]|$)/i, "$1morgen"],
  [/(^|\s)((for )?today|(na )?(dziś|dzisiaj)|(на )?сегодня)(?=[\s:,.!]|$)/i, "$1heute"],
];

/** Kurze Befehle in Englisch, Polnisch und Russisch in die Form bringen, die `parseRules` kennt. */
export function toRuleText(text: string): string {
  let s = text;
  for (const [re, de] of WORDS) s = s.replace(re, de);
  return s;
}

type Say = {
  today: string; on: (d: string) => string; nobody: (day: string) => string; none: string; nextNone: string; lateNone: string; weekNone: string; tasksNone: string;
  late: (n: number) => string; week: (n: number) => string; tasks: (n: number) => string; more: (n: number) => string; hours: (h: string) => string; until: string;
  hello: (n: string) => string; thanks: string; lost: string[]; doing: string; taskFailed: string;
};

export const SAY: Record<Lang, Say> = {
  de: {
    today: "Heute", on: (d) => `Am ${d}`, nobody: (d) => `${d} ist niemand eingeplant.`, none: "Heute ist alles erledigt.", nextNone: "Im Plan steht gerade keine weitere Schicht für dich.",
    lateNone: "Nichts ist überfällig.", weekNone: "Diese Woche ist nichts offen.", tasksNone: "Es ist keine Aufgabe offen.",
    late: (n) => `${n} überfällig:`, week: (n) => `${n} offen bis Ende der Woche:`, tasks: (n) => `${n} offen:`, more: (n) => `und ${n} weitere`, hours: (h) => `Diesen Monat sind es bisher ${h}.`, until: "bis",
    hello: (n) => `Hallo ${n}! Was steht an?`, thanks: "Gern. Sag einfach Bescheid, wenn noch etwas ist.", lost: [], doing: "", taskFailed: "Die Aufgaben ließen sich gerade nicht lesen.",
  },
  en: {
    today: "Today", on: (d) => `On ${d}`, nobody: (d) => `${d}: nobody is scheduled.`, none: "Everything is done for today.", nextNone: "There is no further shift for you in the rota right now.",
    lateNone: "Nothing is overdue.", weekNone: "Nothing is open this week.", tasksNone: "There are no open tasks.",
    late: (n) => `${n} overdue:`, week: (n) => `${n} open until the end of the week:`, tasks: (n) => `${n} open:`, more: (n) => `and ${n} more`, hours: (h) => `So far it is ${h} this month.`, until: "until",
    hello: (n) => `Hello ${n}! What can I do for you?`, thanks: "You’re welcome. Just let me know if there is anything else.",
    lost: ["I did not quite get that. Try for example:", "“Which tasks are open?”", "“When is my next shift?”", "“New task: clean windows tomorrow”"], doing: "I will do this once you confirm:", taskFailed: "The tasks could not be read right now.",
  },
  pl: {
    today: "Dziś", on: (d) => `Dnia ${d}`, nobody: (d) => `${d}: nikt nie jest zaplanowany.`, none: "Na dziś wszystko zrobione.", nextNone: "W grafiku nie ma teraz kolejnej zmiany dla ciebie.",
    lateNone: "Nic nie jest zaległe.", weekNone: "W tym tygodniu nic nie jest otwarte.", tasksNone: "Nie ma otwartych zadań.",
    late: (n) => `Zaległe: ${n}`, week: (n) => `Otwarte do końca tygodnia: ${n}`, tasks: (n) => `Otwarte: ${n}`, more: (n) => `i jeszcze ${n}`, hours: (h) => `W tym miesiącu to na razie ${h}.`, until: "do",
    hello: (n) => `Cześć ${n}! W czym mogę pomóc?`, thanks: "Proszę bardzo. Daj znać, jeśli będzie coś jeszcze.",
    lost: ["Nie do końca rozumiem. Spróbuj na przykład:", "„Które zadania są otwarte?”", "„Kiedy mam następną zmianę?”", "„Nowe zadanie: mycie okien jutro”"], doing: "Zrobię to po twoim potwierdzeniu:", taskFailed: "Nie udało się teraz odczytać zadań.",
  },
  ru: {
    today: "Сегодня", on: (d) => `${d}`, nobody: (d) => `${d}: никто не запланирован.`, none: "На сегодня всё сделано.", nextNone: "В графике пока нет следующей смены для тебя.",
    lateNone: "Ничего не просрочено.", weekNone: "На этой неделе ничего не открыто.", tasksNone: "Открытых задач нет.",
    late: (n) => `Просрочено: ${n}`, week: (n) => `Открыто до конца недели: ${n}`, tasks: (n) => `Открыто: ${n}`, more: (n) => `и ещё ${n}`, hours: (h) => `В этом месяце пока ${h}.`, until: "до",
    hello: (n) => `Привет, ${n}! Чем помочь?`, thanks: "Пожалуйста. Скажи, если нужно что-то ещё.",
    lost: ["Я не совсем понял. Попробуй, например:", "«Какие задачи открыты?»", "«Когда моя следующая смена?»", "«Новая задача: помыть окна завтра»"], doing: "Сделаю после твоего подтверждения:", taskFailed: "Сейчас не удалось прочитать задачи.",
  },
};

/** Begrüßung und Dank in den anderen Sprachen; Deutsch macht `parseRules`. */
export function smallTalk(text: string, lang: Lang, name: string): string | null {
  const t = text.toLowerCase().trim();
  if (/^(hi|hey|hello|good (morning|evening|afternoon)|cześć|dzień dobry|hej|привет|здравствуй\S*|добрый \S+)[\s!.,?👋]*(nello)?[\s!.?]*$/.test(t)) return SAY[lang].hello(name);
  if (/^(thanks|thank you|great|perfect|dzięki|dziękuję|super|спасибо|отлично)[\s!.]*$/.test(t)) return SAY[lang].thanks;
  return null;
}
