/**
 * Wochenplanung per Satz (Stefan, 02.01.2027: „Plane diese Woche die Schichten für mein Objekt Injoy … keiner hat Bock, ewig oft
 * einzeln zu planen"). Nello plant, die Leitung gibt nur frei oder ändert.
 *
 * Alles hier sind feste Regeln, kein Sprachmodell: So geht es immer und kostet nichts. Ein Sprachmodell darf höchstens den Satz in
 * denselben Auftrag (`WeekOrder`) übersetzen (Werkzeug `schifta_week_plan`), gerechnet wird trotzdem hier.
 *
 * Gelernt wird aus dem, was da ist:
 *  - Bedarf je Objekt (lib/assignment), sonst der Verlauf der letzten acht Wochen (welche Wochentage, welche Zeiten, wie viele Leute,
 *    auch alle zwei Wochen), sonst der Rhythmus der Reinigungsart (lib/onsite), sonst die Arbeitstage der Firma.
 *  - Wer dort meist arbeitet (je Objekt und Wochentag), Verfügbarkeiten und Wünsche, Vertragsstunden (lib/terms), Pensum.
 *  - Harte Grenzen aus `entryConflicts`: genehmigte Abwesenheit, keine Doppelbelegung, 11 Stunden Ruhezeit, Höchststunden am Tag
 *    (je Land, in Deutschland 10) und in der Woche. Dazu der Weg zwischen zwei Objekten am selben Tag, wenn beide einen Standort haben.
 *  - Feiertage der Region werden ausgelassen und genannt.
 *
 * Eine Abwesenheit heißt hier immer nur „abwesend": Der Grund (Urlaub, krank) steht in keinem Satz, den dieses Modul schreibt.
 * Eingetragen wird nichts. Der Vorschlag liegt als Entwurf in lib/ai/plan-draft und wird erst mit `confirmDraft` zu echten Einsätzen.
 */
import { randomUUID } from "crypto";
import { addDays, datesBetween, entryConflicts, listDemands, minutesOf, planningSettings, spanOf, workMinutes, type Conflict, type PersonData } from "../assignment";
import { windowsForDate, withinWindows } from "../availability2";
import { distanceMeters } from "../geo";
import { holidaysOf } from "../holidays";
import { loadOnSite } from "../onsite";
import { regionOf } from "../region-server";
import { termsFor } from "../terms";
import { weekdayOf, type Company, type JobSite, type PlanningSettings, type ScheduleEntry } from "../types";
import { berlinToday, getDraft, saveDraft, teamPeople, type DraftCandidate, type DraftSlot, type PlanDraft } from "./plan-draft";

/* ── Der Auftrag ─────────────────────────────────────────────────────── */

export type PersonRef = { name: string; email: string };
export type SiteRef = { id: string; name: string };
/** „Lena nur vormittags", „Volker nur montags": die Person kommt nur in Plätze, die ganz in die Grenze passen. */
export type PersonLimit = { email: string; from?: string; to?: string; days?: number[] };
/** „Dienstag lieber Anna": die Person geht vor, wenn sie kann. Ohne Wochentag gilt es für alle Tage. */
export type Wish = { email: string; weekday?: number };
export type DayTime = { weekday?: number; startTime: string; endTime: string };
export type WeekOrder = {
  /** Montag der Woche, die geplant wird. */
  monday: string;
  /** Leer heißt: alle Objekte der Firma. */
  siteIds: string[];
  without: string[];
  limits: PersonLimit[];
  wishes: Wish[];
  likeLastWeek: boolean;
  /** Nur diese Wochentage (0 = Montag). */
  days?: number[];
  /** Diese Wochentage fallen weg. */
  dropDays?: number[];
  /** Diese Wochentage kommen dazu, auch wenn der Verlauf sie nicht kennt. */
  addDays?: number[];
  /** Feste Uhrzeit, für alle Tage oder einen Wochentag. */
  times?: DayTime[];
};
/** Was die Leitung an einer Zeile von Hand geändert hat. `email: null` heißt: offen lassen. */
export type SlotPin = { email?: string | null; startTime?: string; endTime?: string; removed?: boolean };

const WD = ["montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonntag"];
const WD_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const WD_ADV = ["montags", "dienstags", "mittwochs", "donnerstags", "freitags", "samstags", "sonntags"];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const norm = (s: string | undefined) => (s || "").trim().toLowerCase();
const firstOf = (name: string) => name.trim().split(/\s+/)[0] || name;
const pad = (n: number) => String(n).padStart(2, "0");
const daysApart = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const placeOf = (e: { label?: string; title?: string }) => norm(e.label || e.title);
const dayShort = (d: string) => `${WD_SHORT[weekdayOf(d)]} ${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
const blank = (t: string, from: number, to: number) => t.slice(0, from) + " ".repeat(Math.max(0, to - from)) + t.slice(to);
const wdPattern = `(?:${WD.join("|")}|sonnabend)s?`;
const wdIndex = (word: string) => { const w = word.toLowerCase().replace(/s$/, ""); return w === "sonnabend" ? 5 : WD.indexOf(w); };

/** Ist das ein Auftrag für eine ganze Woche (und keine Frage, kein einzelner Einsatz)? */
export function isWeekOrder(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (!t || t.length > 400 || /\?\s*$/.test(t)) return false;
  if (/^(wie|wer|was|wann|wo|welche\p{L}*|zeig\p{L}*|gibt|ist|sind|hat|haben|steht|stimmt|who|what|when|show)(?!\p{L})/u.test(t)) return false;
  if (/(?<!\p{L})monat/u.test(t)) return false;
  const plans = /(?<!\p{L})(?:plan\p{L}*|einteil\p{L}*|teil\p{L}*\s.*\sein|besetz\p{L}*|verteil\p{L}*|dienstplan|wochenplan|schichtplan|einsatzplan|mach\p{L}*\s.*(?:plan|schichten|einsätze)|schedule|roster|rota)(?!\p{L})/u.test(t);
  const week = /(?<!\p{L})(?:woche|wochenplan|week)(?!\p{L})/u.test(t);
  // Die Vorschläge zum Antippen gibt es in allen Sprachen der App: derselbe Satz muss überall ankommen.
  const other = /(?<!\p{L})(?:zaplanuj|rozplanuj)(?!\p{L}).*tydzie|tygodni.*(?:zaplanuj|rozplanuj)|(?:спланируй|запланируй|распредели).*недел|(?:خط\p{M}*ط|جدول).*(?:ال)?[أا]سبوع|(?<!\p{L})(?:planifiko|plano)(?!\p{L}).*jav[ëe]/u.test(t);
  return (plans && week) || other;
}

function mondayFrom(today: string, text: string): string {
  const t = text.replace(/wie\s+(?:in\s+der\s+)?(?:letzte|vorige|vergangene)[nr]?\s+woche|like last week/g, " ");
  const mon = addDays(today, -weekdayOf(today));
  if (/übernächste[nr]?\s+woche/.test(t)) return addDays(mon, 14);
  if (/(?:nächste|naechste|kommende|folgende)[nr]?\s+woche|next week|przyszły\p{L}*\s+tydzie|przyszłym\s+tygodni|następn\p{L}*\s+tydzie|следующ\p{L}*\s+недел|[أا]سبوع\s+(?:القادم|المقبل)|jav\p{L}*\s+(?:tjetër|e ardhshme)/u.test(t)) return addDays(mon, 7);
  if (/(?:diese|dieser|laufende|aktuelle)[rn]?\s+woche|this week|(?:ten|tym)\s+tyd?[gz]\p{L}*|эт\p{L}*\s+недел|هذا\s+ال[أا]سبوع|këtë\s+jav/u.test(t)) return mon;
  // Ohne Angabe am Wochenende ist die Woche gemeint, die kommt.
  return weekdayOf(today) >= 5 ? addDays(mon, 7) : mon;
}

/** Objekte im Satz: der ganze Name, sonst ein Wort, das nur zu einem Objekt gehört („Injoy" für „Injoy Fitness Landshut"). */
export function sitesIn(text: string, sites: SiteRef[]): SiteRef[] {
  const t = text.toLowerCase();
  const whole = sites.filter((s) => s.name.trim().length >= 2 && new RegExp(`(?<!\\p{L})${esc(norm(s.name))}(?!\\p{L})`, "u").test(t));
  if (whole.length) return whole;
  const generic = new Set(["objekt", "reinigung", "gmbh", "firma", "haus", "nord", "süd", "west", "ost", ...WD]);
  const words = (n: string) => norm(n).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !generic.has(w));
  return sites.filter((s) => words(s.name).some((w) => new RegExp(`(?<!\\p{L})${esc(w)}(?!\\p{L})`, "u").test(t) && sites.filter((x) => words(x.name).includes(w)).length === 1));
}

type Hit = { p: PersonRef; at: number; end: number };
/** Vornamen im Satz. Heißen zwei gleich, zählt nur der ganze Name: sonst wird nachgefragt. */
function peopleIn(t: string, people: PersonRef[]): { hits: Hit[]; unclear: string | null } {
  const hits: Hit[] = [];
  let unclear: string | null = null;
  for (const p of people) {
    const f = firstOf(p.name).toLowerCase();
    if (f.length < 2) continue;
    const twins = people.filter((x) => firstOf(x.name).toLowerCase() === f);
    const want = twins.length > 1 ? norm(p.name).replace(/\s+/g, "\\s+") : esc(f);
    const re = new RegExp(`(?<!\\p{L})${twins.length > 1 ? want : want}s?(?!\\p{L})`, "gu");
    let m: RegExpExecArray | null;
    while ((m = re.exec(t))) hits.push({ p, at: m.index, end: m.index + m[0].length });
    if (twins.length > 1 && !hits.some((h) => twins.some((x) => x.email === h.p.email)) && new RegExp(`(?<!\\p{L})${esc(f)}s?(?!\\p{L})`, "u").test(t)) unclear = twins.map((x) => x.name).join(", ");
  }
  return { hits: hits.sort((a, b) => a.at - b.at), unclear };
}

const clock = (h: string, m?: string) => { const hh = Number(h), mm = Number(m || 0); return hh <= 24 && mm <= 59 ? `${pad(hh === 24 ? 23 : hh)}:${pad(hh === 24 ? 59 : mm)}` : null; };
function rangeIn(t: string): { start: string; end: string; at: number; len: number } | null {
  const m = /(?:von\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(?:uhr\s*)?(?:bis|–|-)\s*(\d{1,2})(?:[:.](\d{2}))?(?:\s*uhr)?/.exec(t);
  if (!m) return null;
  const start = clock(m[1], m[2]), end = clock(m[3], m[4]);
  return start && end && start !== end ? { start, end, at: m.index, len: m[0].length } : null;
}

/** Wochentage in einem Stück Text: „Montag bis Mittwoch", „Montag, Mittwoch und Freitag", „werktags". */
function daysIn(t: string): { days: number[]; spans: [number, number][] } {
  const days = new Set<number>(), spans: [number, number][] = [];
  const range = new RegExp(`(${wdPattern})\\s*(?:bis|–|-)\\s*(${wdPattern})`, "g");
  let m: RegExpExecArray | null, rest = t;
  while ((m = range.exec(t))) {
    const a = wdIndex(m[1]), b = wdIndex(m[2]);
    if (a < 0 || b < 0) continue;
    for (let d = a; ; d = (d + 1) % 7) { days.add(d); if (d === b) break; }
    spans.push([m.index, m.index + m[0].length]);
    rest = blank(rest, m.index, m.index + m[0].length);
  }
  const one = new RegExp(`(?<!\\p{L})(${wdPattern})(?!\\p{L})`, "gu");
  while ((m = one.exec(rest))) { const d = wdIndex(m[1]); if (d >= 0) { days.add(d); spans.push([m.index, m.index + m[0].length]); } }
  const work = /(?<!\p{L})(?:werktags|unter der woche|wochentags)(?!\p{L})/u.exec(rest);
  if (work) { [0, 1, 2, 3, 4].forEach((d) => days.add(d)); spans.push([work.index, work.index + work[0].length]); }
  return { days: [...days].sort((a, b) => a - b), spans };
}

/** Was hinter „nur" steht: Tageszeit, Uhrzeit oder Wochentage. */
function limitFrom(rest: string): Omit<PersonLimit, "email"> | null {
  const out: Omit<PersonLimit, "email"> = {};
  const r = rangeIn(rest);
  if (r) { out.from = r.start; out.to = r.end; }
  else if (/vormittag|morgens|(?<!\p{L})früh(?!\p{L})|in der früh|mornings?/u.test(rest)) out.to = "13:00";
  else if (/nachmittag|afternoons?/.test(rest)) { out.from = "12:00"; out.to = "18:30"; }
  else if (/abends|am abend|evenings?/.test(rest)) out.from = "17:00";
  else {
    const till = /bis\s+(\d{1,2})(?:[:.](\d{2}))?/.exec(rest), since = /ab\s+(\d{1,2})(?:[:.](\d{2}))?/.exec(rest);
    if (till) out.to = clock(till[1], till[2]) || undefined;
    if (since) out.from = clock(since[1], since[2]) || undefined;
  }
  const d = daysIn(rest).days;
  if (d.length) out.days = d;
  return out.from || out.to || out.days ? out : null;
}

export type ReadOrder = { order: WeekOrder; found: string[]; ask?: string };

/**
 * Liest den Satz. `base` ist der bisherige Auftrag, wenn die Leitung nachbessert („Dienstag lieber Anna", „ohne Volker", „Mittwoch raus").
 * `found` sagt, was verstanden wurde; ist es leer, war es keine Änderung am Plan.
 */
export function readWeekOrder(text: string, ctx: { today: string; people: PersonRef[]; sites: SiteRef[] }, base?: WeekOrder): ReadOrder {
  let t = ` ${text.toLowerCase().replace(/[„“"”]/g, " ")} `;
  const found: string[] = [];
  const order: WeekOrder = base
    ? { ...base, siteIds: [...base.siteIds], without: [...base.without], limits: base.limits.map((l) => ({ ...l })), wishes: base.wishes.map((w) => ({ ...w })), times: base.times?.map((x) => ({ ...x })) }
    : { monday: mondayFrom(ctx.today, t), siteIds: [], without: [], limits: [], wishes: [], likeLastWeek: false };

  const like = /(?:genau(?:so)?\s+)?wie\s+(?:in\s+der\s+)?(?:letzte|vorige|vergangene)[nr]?\s+woche|like last week/.exec(t);
  if (like) { order.likeLastWeek = true; found.push("wie-letzte-woche"); t = blank(t, like.index, like.index + like[0].length); }
  if (base && /(?:nächste|naechste|kommende)[nr]?\s+woche|next week/.test(t)) { order.monday = addDays(addDays(ctx.today, -weekdayOf(ctx.today)), 7); found.push("woche"); }

  // Objekte: im ersten Satz wählen sie aus, beim Nachbessern kommen sie mit „auch" dazu.
  const named = sitesIn(t, ctx.sites);
  if (named.length) {
    if (!base) order.siteIds = named.map((s) => s.id);
    else if (/(?<!\p{L})(?:auch|zusätzlich|dazu|plus|und)(?!\p{L})/u.test(t) && named.some((s) => !order.siteIds.includes(s.id)) && order.siteIds.length) { order.siteIds = [...new Set([...order.siteIds, ...named.map((s) => s.id)])]; found.push("objekt"); }
    for (const s of named) { const i = t.indexOf(norm(s.name)); if (i >= 0) t = blank(t, i, i + norm(s.name).length); }
  }

  // Menschen: ausnehmen, begrenzen, vorziehen.
  const { hits, unclear } = peopleIn(t, ctx.people);
  let chain: "without" | "only" | null = null, lastEnd = -1;
  const onlyThese: string[] = [];
  const setLimit = (l: PersonLimit) => { order.limits = [...order.limits.filter((x) => x.email !== l.email), l]; };
  const drop = (email: string) => { if (!order.without.includes(email)) order.without.push(email); order.wishes = order.wishes.filter((w) => w.email !== email); };
  for (const h of hits) {
    const before = t.slice(Math.max(0, h.at - 32), h.at), after = t.slice(h.end, h.end + 64);
    const between = lastEnd >= 0 ? t.slice(lastEnd, h.at) : "";
    const joined = Boolean(chain) && /^\s*(?:,|und|oder|&|\+|sowie)?\s*$/.test(between);
    const linked = joined && chain === "without";
    // „nur Anna", „nur mit Anna und Lena": alle anderen sind ausgenommen.
    const alone = /(?<!\p{L})(?:nur|only|ausschließlich)\s+(?:mit\s+|with\s+)?$/u.test(before) || (joined && chain === "only");
    let cut: [number, number] = [h.at, h.end];
    const nearDayBefore = new RegExp(`(${wdPattern})\\s+(?:lieber|bitte|besser|macht|übernimmt|soll|kommt|mit|dann|doch|wieder|:)?\\s*(?:nicht\\s+|statt\\s+)?$`).exec(before);
    const nearDayAfter = new RegExp(`^\\s*(?:lieber|soll|macht|übernimmt|kommt|bitte|dann|besser|arbeitet)?\\s*(?:am|an|den|für)?\\s*(${wdPattern})(?!\\p{L})`, "u").exec(after);
    const back = /(?:wieder|doch)\s+(?:mit\s+)?$/.test(before) || /^\s+(?:doch|wieder)(?:\s+dabei|\s+mit)?(?!\p{L})/u.test(after);
    const only = /^\s*(?:kann|darf|soll|arbeitet|möchte|will|geht)?\s*(?:bitte\s+)?(?:nur|erst|only)\s+([^,.;]*)/.exec(after) || /^\s*(?:kann|darf|arbeitet)?\s*((?:bis|ab)\s+\d{1,2}[^,.;]*)/.exec(after);
    const gone = /(?:ohne|außer|ausser|without)\s+(?:den\s+|die\s+)?$/.test(before) || linked
      || /^\s*(?:ist|kann|hat|fällt)?\s*(?:diese\s+woche\s+|nächste\s+woche\s+|da\s+)?(?:nicht(?:\s+da(?:bei)?|\s+dabei|\s+verfügbar)?|raus|weg|fehlt|aus|frei)(?!\p{L})/u.test(after);
    const notHim = /(?:nicht|statt|anstatt|anstelle von)\s+(?:den\s+|die\s+)?$/.test(before);
    if (alone && !nearDayBefore && !nearDayAfter) {
      onlyThese.push(h.p.email);
      found.push("nur-wer"); chain = "only";
    } else if (back && base) {
      order.without = order.without.filter((e) => e !== h.p.email);
      order.limits = order.limits.filter((l) => l.email !== h.p.email);
      found.push("wieder"); chain = null;
    } else if (only && limitFrom(only[1])) {
      setLimit({ email: h.p.email, ...limitFrom(only[1])! });
      cut = [h.at, h.end + only[0].length];
      found.push("nur"); chain = null;
    } else if (notHim && (nearDayBefore || nearDayAfter)) {
      // „Dienstag nicht Volker": nur an dem Tag ausnehmen.
      const day = wdIndex((nearDayBefore || nearDayAfter)![1]);
      const old = order.limits.find((l) => l.email === h.p.email);
      setLimit({ ...(old || { email: h.p.email }), days: (old?.days || [0, 1, 2, 3, 4, 5, 6]).filter((d) => d !== day) });
      order.wishes = order.wishes.filter((w) => !(w.email === h.p.email && (w.weekday === undefined || w.weekday === day)));
      found.push("ohne-tag"); chain = null;
    } else if (gone || notHim) {
      drop(h.p.email);
      if (!/^\s*(?:ist|kann|hat|fällt)/.test(after)) chain = "without";
      const tail = /^\s*(?:ist|kann|hat|fällt)?\s*(?:diese\s+woche\s+|nächste\s+woche\s+|da\s+)?(?:nicht(?:\s+da(?:bei)?|\s+dabei|\s+verfügbar)?|raus|weg|fehlt|aus|frei)(?!\p{L})/u.exec(after);
      if (tail && !/(?:ohne|außer|ausser|without)\s+(?:den\s+|die\s+)?$/.test(before) && !linked) cut = [h.at, h.end + tail[0].length];
      found.push("ohne");
    } else if (nearDayBefore || nearDayAfter) {
      const day = wdIndex((nearDayBefore || nearDayAfter)![1]);
      order.wishes = [...order.wishes.filter((w) => w.weekday !== day), { email: h.p.email, weekday: day }];
      order.without = order.without.filter((e) => e !== h.p.email);
      if (nearDayBefore) cut = [h.at - nearDayBefore[0].length, h.end]; else cut = [h.at, h.end + nearDayAfter![0].length];
      found.push("lieber"); chain = null;
    } else if (/(?:lieber|besser|bitte|nimm|nehm\p{L}*|mit|für)\s+$/u.test(before) || /^\s*(?:soll|macht|übernimmt|lieber|bitte)(?!\p{L})/u.test(after)) {
      order.wishes = [...order.wishes.filter((w) => w.weekday !== undefined), { email: h.p.email }];
      order.without = order.without.filter((e) => e !== h.p.email);
      found.push("lieber"); chain = null;
    } else chain = null;
    lastEnd = h.end;
    t = blank(t, Math.max(0, cut[0]), cut[1]);
  }

  if (onlyThese.length) {
    order.without = ctx.people.map((p) => p.email).filter((e) => !onlyThese.includes(e));
    order.wishes = order.wishes.filter((w) => onlyThese.includes(w.email));
  }

  // Tage streichen oder dazunehmen.
  const dropRe = new RegExp(`(?:(${wdPattern})\\s+(?:raus|weg|streichen|streich\\p{L}*|entfällt|fällt\\s+aus|nicht|löschen|frei\\s+lassen|freilassen|kein\\p{L}*\\s+einsatz)|(?:ohne|kein\\p{L}*|nicht\\s+am|streich\\p{L}*|lösch\\p{L}*|lass\\p{L}*)\\s+(?:den\\s+|am\\s+)?(${wdPattern})(?:\\s+(?:weg|aus|raus|frei))?)(?!\\p{L})`, "gu");
  let m: RegExpExecArray | null;
  while ((m = dropRe.exec(t))) {
    const d = wdIndex(m[1] || m[2]);
    if (d < 0) continue;
    order.dropDays = [...new Set([...(order.dropDays || []), d])];
    order.addDays = order.addDays?.filter((x) => x !== d);
    if (order.days) order.days = order.days.filter((x) => x !== d);
    found.push("tag-raus");
    t = blank(t, m.index, m.index + m[0].length);
  }
  const addRe = new RegExp(`(?:(?:auch|zusätzlich|dazu|plus|und)\\s+(?:noch\\s+)?(?:am\\s+|den\\s+)?(${wdPattern})|(${wdPattern})\\s+(?:auch|dazu|zusätzlich|mit\\s+rein|noch\\s+dazu))(?!\\p{L})`, "gu");
  while (base && (m = addRe.exec(t))) {
    const d = wdIndex(m[1] || m[2]);
    if (d < 0) continue;
    order.addDays = [...new Set([...(order.addDays || []), d])];
    order.dropDays = order.dropDays?.filter((x) => x !== d);
    found.push("tag-dazu");
    t = blank(t, m.index, m.index + m[0].length);
  }

  // Uhrzeit und übrige Wochentage.
  const r = rangeIn(t);
  if (r) t = blank(t, r.at, r.at + r.len);
  const left = daysIn(t);
  // „nur Montag bis Mittwoch" begrenzt die Tage; „Dienstag von 9 bis 12" gibt nur dem Dienstag eine andere Zeit.
  const onlyDays = left.days.length > 0 && /(?<!\p{L})nur(?!\p{L})/u.test(t);
  if (r) {
    const perDay = left.days.length > 0 && !onlyDays;
    const list = perDay ? left.days.map((weekday) => ({ weekday, startTime: r.start, endTime: r.end })) : [{ startTime: r.start, endTime: r.end }];
    order.times = [...(order.times || []).filter((x) => (perDay ? !left.days.includes(x.weekday ?? -1) : false)), ...list];
    found.push("zeit");
  }
  if (left.days.length && (onlyDays || (!r && !base))) {
    order.days = left.days;
    order.dropDays = order.dropDays?.filter((d) => !left.days.includes(d));
    found.push("tage");
  }
  return { order, found, ...(unclear ? { ask: `Wen meinst du: ${unclear}?` } : {}) };
}

/* ── Was das Objekt braucht ──────────────────────────────────────────── */

type Want = { key: string; site: JobSite; date: string; startTime: string; endTime: string; source: DraftSlot["source"]; demandId?: string; prefer?: string; every?: 2 };

/** Die übliche Uhrzeit der Firma aus dem Verlauf, sonst 08:00 bis 11:00 wie bei „Plan mit KI". */
function usualTime(entries: ScheduleEntry[]): { startTime: string; endTime: string } {
  const n = new Map<string, number>();
  for (const e of entries) if (e.endTime) n.set(`${e.startTime}|${e.endTime}`, (n.get(`${e.startTime}|${e.endTime}`) || 0) + 1);
  const best = [...n.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!best) return { startTime: "08:00", endTime: "11:00" };
  const [startTime, endTime] = best[0].split("|");
  return { startTime, endTime };
}

/**
 * Verlauf eines Objekts in den acht Wochen vor der geplanten Woche: Ein Wochentag zählt, wenn er zuletzt (vor höchstens zwei Wochen) und in
 * mindestens der Hälfte der Wochen dran war. Alle zwei Wochen wird erkannt und nur geplant, wenn die Woche dran ist. Übernommen wird, was am
 * letzten solchen Tag stand: so zählt eine neue Uhrzeit sofort, und ein einmaliger Sondereinsatz kommt nicht jede Woche wieder.
 */
export function sitePattern(siteName: string, entries: ScheduleEntry[], monday: string): { weekday: number; startTime: string; endTime: string; count: number; every: 1 | 2 }[] {
  const n = norm(siteName), ago = (d: string) => Math.round(daysApart(addDays(d, -weekdayOf(d)), monday) / 7);
  const known = entries.filter((e) => placeOf(e) === n && e.date < monday && e.date >= addDays(monday, -112) && e.endTime);
  if (!known.length) return [];
  // „Zuletzt" zählt ab der jüngsten Woche, in der am Objekt überhaupt etwas stand: wer vier Wochen voraus plant, verliert den Rhythmus nicht.
  const newest = Math.min(...known.map((e) => ago(e.date)));
  const weekNo = (d: string) => ago(d) - newest + 1;
  const past = known.filter((e) => weekNo(e.date) <= 8);
  const span = Math.max(...past.map((e) => weekNo(e.date)));
  const out: { weekday: number; startTime: string; endTime: string; count: number; every: 1 | 2 }[] = [];
  for (let wd = 0; wd < 7; wd++) {
    const onDay = past.filter((e) => weekdayOf(e.date) === wd);
    if (!onDay.length) continue;
    const weeks = [...new Set(onDay.map((e) => weekNo(e.date)))].sort((a, b) => a - b);
    const alternate = span >= 4 && weeks.length >= 2 && weeks.every((w, i) => i === 0 || w - weeks[i - 1] === 2);
    let every: 0 | 1 | 2 = 0;
    // Alle zwei Wochen: dran ist die Woche, wenn der letzte Einsatz eine gerade Zahl von Wochen zurückliegt.
    if (alternate) every = (weeks[0] + newest - 1) % 2 === 0 ? 2 : 0;
    else if (span <= 1 || (weeks[0] <= 2 && weeks.length >= Math.max(2, Math.ceil(span * 0.5)))) every = 1;
    if (!every) continue;
    const last = onDay.filter((e) => weekNo(e.date) === weeks[0]);
    const byTime = new Map<string, number>();
    for (const e of last) byTime.set(`${e.startTime}|${e.endTime}`, (byTime.get(`${e.startTime}|${e.endTime}`) || 0) + 1);
    for (const [k, count] of byTime) { const [startTime, endTime] = k.split("|"); out.push({ weekday: wd, startTime, endTime, count, every }); }
  }
  return out.sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime));
}

/** Rhythmus der Reinigungsart, wenn es weder Bedarf noch Verlauf gibt. */
function rhythmDays(rhythm: string | undefined, workdays: number[]): number[] | null {
  const r = norm(rhythm);
  if (r === "täglich") return workdays;
  if (r === "mehrmals pro woche") { const want = [0, 2, 4].filter((d) => workdays.includes(d)); return want.length >= 2 ? want : workdays.filter((_, i) => i % 2 === 0); }
  if (r === "wöchentlich") return workdays.slice(0, 1);
  return null;
}

/* ── Wer passt ───────────────────────────────────────────────────────── */

type Stat = { total: number; byDay: number[]; lastWeek: Set<string> };
type Fit = { ok: true; score: number; reasons: string[]; warn?: string } | { ok: false; why: string };

/** Fahrzeit zwischen zwei Objekten, grob und eher vorsichtig: Luftlinie mal 1,3 bei 35 km/h, dazu fünf Minuten. Ohne Standort: unbekannt. */
export function travelMinutes(a: Pick<JobSite, "lat" | "lng"> | undefined, b: Pick<JobSite, "lat" | "lng"> | undefined): number | null {
  if (!a?.lat || !a.lng || !b?.lat || !b.lng) return null;
  const km = (distanceMeters(a, b) * 1.3) / 1000;
  return km < 0.15 ? 0 : Math.ceil((5 + (km / 35) * 60) / 5) * 5;
}

const blockWord = (c: Conflict): string => {
  switch (c.type) {
    case "absence": return "abwesend";
    case "availability": return "nicht verfügbar";
    case "double": return `hat schon einen Einsatz${c.time ? ` (${c.time} Uhr)` : ""}`;
    case "rest": return "Ruhezeit zu kurz";
    case "day-cap": return `über ${c.need} Stunden am Tag`;
    case "week-cap": return `über ${c.need} Stunden in der Woche`;
    default: return "kann nicht";
  }
};

export type BuildInput = {
  company: Company;
  order: WeekOrder;
  createdBy: string;
  /** Für Prüfungen: fester Tag und feste Uhrzeit statt jetzt. */
  today?: string;
  now?: string;
  /** Derselbe Entwurf wird neu gerechnet (nach „Ändern"). */
  draftId?: string;
  pins?: Record<string, SlotPin>;
  /** Hinweise von außen (Wetter). */
  notes?: string[];
};

/** Rechnet den Vorschlag und legt ihn als Entwurf ab. Nichts wird eingetragen. */
export async function buildWeekPlan(input: BuildInput): Promise<PlanDraft> {
  const { company, order } = input;
  const today = input.today || berlinToday();
  const now = input.now || new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  const to = addDays(order.monday, 6), from = order.monday < today ? today : order.monday;
  const pins = input.pins || {};
  const all = company.sites || [];
  const sites = order.siteIds.length ? all.filter((s) => order.siteIds.includes(s.id)) : all;
  const settings = planningSettings(company);
  const people = await teamPeople(company);
  const everyone = people.flatMap((p) => p.entries);
  const demands = (await listDemands(company.id)).filter((d) => d.active);
  const workdays = company.workdays?.length ? company.workdays : [0, 1, 2, 3, 4];
  const region = regionOf(company);
  const holiday = (d: string) => holidaysOf(Number(d.slice(0, 4)), region).get(d);
  const usual = usualTime(everyone.filter((e) => e.date < order.monday && e.date >= addDays(order.monday, -56)));
  const notes: string[] = [...(input.notes || [])];
  const timeFor = (wd: number) => order.times?.find((x) => x.weekday === wd) || order.times?.find((x) => x.weekday === undefined);
  const siteByName = new Map(all.map((s) => [norm(s.name), s]));

  /* 1. Plätze */
  const wants: Want[] = [];
  const skipped = new Set<string>();
  for (const site of sites) {
    const n = norm(site.name);
    const siteDemands = demands.filter((d) => norm(d.siteName) === n);
    const lastWeek = order.likeLastWeek ? everyone.filter((e) => placeOf(e) === n && e.date >= addDays(order.monday, -7) && e.date < order.monday && e.endTime) : [];
    const pattern = siteDemands.length || lastWeek.length ? [] : sitePattern(site.name, everyone, order.monday);
    let rhythm: number[] | null = null;
    if (!siteDemands.length && !lastWeek.length && !pattern.length) {
      const services = (await loadOnSite(company, site).catch(() => null))?.services || [];
      const lead = services.find((s) => s.id === "unterhalt" && rhythmDays(s.rhythm, workdays)) || services.find((s) => rhythmDays(s.rhythm, workdays));
      rhythm = lead ? rhythmDays(lead.rhythm, workdays) : null;
    }
    if (order.likeLastWeek && !lastWeek.length && !siteDemands.length) notes.push(`Letzte Woche stand bei ${site.name} nichts im Plan. Ich nehme, was dort sonst üblich ist.`);
    if (!siteDemands.length && !lastWeek.length && !pattern.length && !rhythm) notes.push(`Für ${site.name} gibt es noch keinen Verlauf: Ich schlage die Arbeitstage der Firma vor, ${usual.startTime} bis ${usual.endTime} Uhr.`);
    for (const date of datesBetween(from, to)) {
      const wd = weekdayOf(date);
      const list: Omit<Want, "key" | "site" | "date">[] = [];
      if (siteDemands.length) {
        for (const d of siteDemands) {
          if (date < d.validFrom || (d.validTo && date > d.validTo) || !d.weekdays.includes(wd)) continue;
          for (let i = 0; i < d.headcount; i++) list.push({ startTime: d.startTime, endTime: d.endTime, source: "bedarf", demandId: d.id });
        }
      } else if (lastWeek.length) {
        for (const e of lastWeek.filter((x) => x.date === addDays(date, -7))) list.push({ startTime: e.startTime, endTime: e.endTime!, source: "verlauf", prefer: e.userEmail.toLowerCase() });
      } else if (pattern.length) {
        for (const p of pattern.filter((x) => x.weekday === wd)) for (let i = 0; i < p.count; i++) list.push({ startTime: p.startTime, endTime: p.endTime, source: "verlauf", ...(p.every === 2 ? { every: 2 as const } : {}) });
      } else if ((rhythm || workdays).includes(wd)) {
        list.push({ ...usual, source: rhythm ? "rhythmus" : "vorgabe" });
      }
      if (order.addDays?.includes(wd) && !list.length) list.push({ ...usual, source: "vorgabe" });
      if (!list.length) continue;
      if (order.days && !order.days.includes(wd) && !order.addDays?.includes(wd)) continue;
      if (order.dropDays?.includes(wd)) continue;
      const feast = holiday(date);
      if (feast) { if (!skipped.has(date)) notes.push(`${dayShort(date)} ist ${feast}: nichts geplant.`); skipped.add(date); continue; }
      const fixed = timeFor(wd);
      // Eine feste Uhrzeit gilt für alle Plätze des Tages.
      const slots = fixed ? list.map((w) => ({ ...w, startTime: fixed.startTime, endTime: fixed.endTime })) : list;
      const counter = new Map<string, number>();
      for (const w of slots) {
        const base = `${site.id}|${date}|${w.startTime}-${w.endTime}`;
        const i = counter.get(base) || 0;
        counter.set(base, i + 1);
        const key = `${base}|${i}`;
        const pin = pins[key];
        if (pin?.removed) continue;
        const startTime = pin?.startTime || w.startTime, endTime = pin?.endTime || w.endTime;
        if (date === today && startTime <= now) continue;
        wants.push({ ...w, key, site, date, startTime, endTime });
      }
    }
    // Was an dem Tag zur selben Zeit schon im Plan steht, wird nicht noch einmal geplant.
    for (const date of datesBetween(from, to)) {
      const there = everyone.filter((e) => e.date === date && placeOf(e) === n);
      for (const e of there) {
        const [a, b] = spanOf(e);
        const at = wants.findIndex((w) => w.site.id === site.id && w.date === date && !pins[w.key]?.email && (() => { const [c, d] = spanOf(w); return a < d && c < b; })());
        if (at >= 0) wants.splice(at, 1);
      }
    }
  }
  wants.sort((a, b) => `${a.date}${a.startTime}${a.site.name}`.localeCompare(`${b.date}${b.startTime}${b.site.name}`));
  if (wants.length > 200) { notes.push("Das sind sehr viele Einsätze. Ich zeige die ersten 200."); wants.length = 200; }

  /* 2. Wissen über die Menschen */
  const since = addDays(order.monday, -84);
  const stats = new Map<string, Map<string, Stat>>();
  for (const p of people) {
    const mine = new Map<string, Stat>();
    for (const e of p.entries) {
      if (e.date >= order.monday || e.date < since) continue;
      const k = placeOf(e), s = mine.get(k) || { total: 0, byDay: [0, 0, 0, 0, 0, 0, 0], lastWeek: new Set<string>() };
      s.total += 1; s.byDay[weekdayOf(e.date)] += 1;
      if (e.date >= addDays(order.monday, -7)) s.lastWeek.add(`${weekdayOf(e.date)}|${e.startTime}`);
      mine.set(k, s);
    }
    stats.set(p.user.email.toLowerCase(), mine);
  }
  const target = new Map<string, number>();
  await Promise.all(people.map(async (p) => {
    const terms = await termsFor(company.id, p.user.email, order.monday).catch(() => null);
    const sum = terms ? Object.values(terms.weeklyTarget || {}).reduce((a: number, b) => a + (b || 0), 0) : 0;
    if (sum > 0) target.set(p.user.email.toLowerCase(), sum);
  }));
  const owner = company.ownerEmail.toLowerCase();
  const assigned = new Map<string, ScheduleEntry[]>();
  const weekMinutes = (p: PersonData, extra: ScheduleEntry[]) => [...p.entries, ...extra].filter((e) => e.date >= order.monday && e.date <= to && e.endTime).reduce((n, e) => n + workMinutes(e, settings.country), 0);

  const fit = (p: PersonData, w: Want): Fit => {
    const email = p.user.email.toLowerCase(), wd = weekdayOf(w.date), mine = assigned.get(email) || [];
    if (order.without.includes(email)) return { ok: false, why: "ausgenommen" };
    const limit = order.limits.find((l) => l.email === email);
    if (limit) {
      if (limit.days && !limit.days.includes(wd)) return { ok: false, why: limit.days.length >= 5 ? `nicht ${WD_ADV[wd]}` : `nur ${limit.days.map((d) => WD_ADV[d]).join(", ")}` };
      const [a, b] = spanOf(w);
      if ((limit.from && a < minutesOf(limit.from)) || (limit.to && b > minutesOf(limit.to))) return { ok: false, why: limit.from && limit.to ? `nur ${limit.from} bis ${limit.to} Uhr` : limit.to ? `nur bis ${limit.to} Uhr` : `erst ab ${limit.from} Uhr` };
    }
    const unknown = windowsForDate(p.availability, p.exceptions, w.date) === null;
    const conflicts = entryConflicts(p, w, settings, mine);
    const block = conflicts.find((c) => c.severity === "block" && !(c.type === "availability" && unknown));
    if (block) return { ok: false, why: blockWord(block) };
    // Weg zwischen zwei Objekten am selben Tag.
    const [a, b] = spanOf(w);
    for (const e of [...p.entries, ...mine].filter((x) => x.date === w.date && x.endTime && placeOf(x) !== norm(w.site.name))) {
      const other = siteByName.get(placeOf(e)), need = travelMinutes(other, w.site);
      if (need === null) continue;
      const [c, d] = spanOf(e), gap = c >= b ? c - b : a - d;
      if (gap >= 0 && gap < need) return { ok: false, why: `Weg von ${other?.name || "dort"} braucht etwa ${need} Min.` };
    }
    let score = 0;
    const reasons: string[] = [];
    const s = stats.get(email)?.get(norm(w.site.name));
    if (w.prefer === email) { score += 50; reasons.push("wie letzte Woche"); }
    else if (s?.lastWeek.has(`${wd}|${w.startTime}`)) { score += 5; reasons.push("wie letzte Woche"); }
    if (s && s.byDay[wd] >= 2) { score += 4 + Math.min(2, s.byDay[wd] / 4); reasons.push(`arbeitet dort meist ${WD_ADV[wd]}`); }
    else if (s && s.byDay[wd] === 1) { score += 2.5; reasons.push(`war dort schon ${WD_ADV[wd]}`); }
    else if (s && s.total >= 1) { score += s.total >= 4 ? 3 : 2; reasons.push("kennt das Objekt"); }
    if ((p.user.qualifications || []).map(norm).includes(norm(w.site.name))) { score += 3; reasons.push("für das Objekt eingetragen"); }
    const windows = windowsForDate(p.availability, p.exceptions, w.date);
    if (windows && windows !== "off" && withinWindows(windows, w.startTime, w.endTime)) { score += 2; reasons.push("hat da Zeit eingetragen"); }
    if (p.availability?.undesiredWeekdays?.includes(wd)) { score -= 2; reasons.push(`${WD_ADV[wd]} lieber nicht`); }
    const week = weekMinutes(p, mine), dur = workMinutes(w, settings.country), soll = target.get(email);
    let warn: string | undefined;
    if (soll) {
      if (week + dur <= soll) { score += 2; reasons.push(`Vertragsstunden offen (${Math.round(week / 60)} von ${Math.round(soll / 60)})`); }
      else { score -= week + dur > soll * 1.2 ? 5 : 3; warn = "über den Vertragsstunden"; }
    }
    const pensum = p.availability?.monthlyTarget;
    if (pensum && pensum > 0) {
      const count = [...p.entries, ...mine].filter((e) => e.date.startsWith(w.date.slice(0, 7))).length;
      score += count < pensum ? 1 : -3;
    }
    score -= (week / 60) * 0.15;
    if (email === owner) score -= 4;
    if ([...p.entries, ...mine].some((e) => e.date === w.date && placeOf(e) !== norm(w.site.name))) score -= 0.5;
    const wish = order.wishes.find((x) => x.email === email && (x.weekday === undefined || x.weekday === wd));
    if (wish) { score += 100; reasons.unshift("von dir gewünscht"); }
    if (conflicts.some((c) => c.severity === "warn")) warn = warn || "langer Tag";
    if (!reasons.length) reasons.push(unknown ? "an dem Tag frei, keine Zeiten eingetragen" : "an dem Tag frei");
    return { ok: true, score, reasons, ...(warn ? { warn } : {}) };
  };

  /* 3. Zuteilen: zuerst, was die Leitung festgelegt hat, dann immer der Platz mit den wenigsten Möglichkeiten. */
  const byEmail = new Map(people.map((p) => [p.user.email.toLowerCase(), p]));
  const chosen = new Map<string, { email: string; fit: Extract<Fit, { ok: true }>; pinned?: boolean }>();
  const gaps = new Map<string, string>();
  const put = (w: Want, email: string, f: Extract<Fit, { ok: true }>, pinned = false) => {
    chosen.set(w.key, { email, fit: f, pinned });
    assigned.set(email, [...(assigned.get(email) || []), { id: `plan-${w.key}`, userEmail: email, date: w.date, startTime: w.startTime, endTime: w.endTime, title: w.site.name, label: w.site.name, createdAt: "" }]);
  };
  const take = (w: Want) => {
    const c = chosen.get(w.key);
    if (!c) return;
    chosen.delete(w.key);
    assigned.set(c.email, (assigned.get(c.email) || []).filter((e) => e.id !== `plan-${w.key}`));
  };
  for (const w of wants) {
    const pin = pins[w.key];
    if (!pin || pin.email === undefined) continue;
    if (pin.email === null) { gaps.set(w.key, "Von dir offen gelassen."); continue; }
    const p = byEmail.get(pin.email.toLowerCase());
    const f = p ? fit(p, w) : null;
    if (p && f?.ok) put(w, pin.email.toLowerCase(), { ...f, reasons: ["von dir gewählt"] }, true);
    else gaps.set(w.key, p ? `${firstOf(p.user.name)} kann nicht: ${f && !f.ok ? f.why : "unbekannt"}.` : "Die gewählte Person gehört nicht mehr zum Team.");
  }
  const open = () => wants.filter((w) => !chosen.has(w.key) && !gaps.has(w.key));
  const options = (w: Want) => people.map((p) => ({ p, f: fit(p, w) })).filter((x): x is { p: PersonData; f: Extract<Fit, { ok: true }> } => x.f.ok).sort((a, b) => b.f.score - a.f.score);
  const whyNobody = (w: Want): string => {
    if (!people.length) return "Noch niemand im Team.";
    // Zuerst, was die Leitung nicht schon weiß: wen sie selbst ausgenommen hat, steht hinten.
    const parts = people.map((p) => { const f = fit(p, w); return f.ok ? null : `${firstOf(p.user.name)} ${f.why}`; }).filter((x): x is string => Boolean(x)).sort((a, b) => Number(/ausgenommen$/.test(a)) - Number(/ausgenommen$/.test(b)));
    return `Niemand frei: ${parts.slice(0, 3).join(", ")}${parts.length > 3 ? ` und ${parts.length - 3} weitere` : ""}.`;
  };
  for (let guard = 0; guard < 400; guard++) {
    const rest = open();
    if (!rest.length) break;
    const ranked = rest.map((w) => ({ w, list: options(w) })).sort((a, b) => a.list.length - b.list.length || `${a.w.date}${a.w.startTime}`.localeCompare(`${b.w.date}${b.w.startTime}`));
    const next = ranked[0];
    if (!next.list.length) { gaps.set(next.w.key, ""); continue; }
    put(next.w, next.list[0].p.user.email.toLowerCase(), next.list[0].f);
  }
  // Eine Lücke lässt sich manchmal schließen, wenn zwei tauschen.
  for (const g of wants.filter((w) => gaps.get(w.key) === "")) {
    for (const w2 of wants) {
      const c = chosen.get(w2.key);
      if (!c || c.pinned) continue;
      const p = byEmail.get(c.email)!;
      take(w2);
      const f = fit(p, g);
      const others = f.ok ? options(w2).filter((x) => x.p.user.email.toLowerCase() !== c.email) : [];
      if (f.ok && others.length) {
        put(g, c.email, f);
        // Nach dem Tausch neu bewerten: wer den frei gewordenen Platz jetzt am besten füllt.
        const again = options(w2).filter((x) => x.p.user.email.toLowerCase() !== c.email);
        if (again.length) { put(w2, again[0].p.user.email.toLowerCase(), again[0].f); gaps.delete(g.key); break; }
        take(g);
      }
      put(w2, c.email, c.fit, c.pinned);
    }
  }
  // Ein Wunsch, der nicht ging, wird gesagt und nicht still übergangen.
  for (const wish of order.wishes) {
    const p = byEmail.get(wish.email);
    if (!p) continue;
    const days = wants.filter((w) => wish.weekday === undefined || weekdayOf(w.date) === wish.weekday);
    if (!days.length) { if (wish.weekday !== undefined) notes.push(`Am ${WD[wish.weekday][0].toUpperCase()}${WD[wish.weekday].slice(1)} ist nichts zu planen.`); continue; }
    if (days.some((w) => chosen.get(w.key)?.email === wish.email)) continue;
    const w = days[0], mine = chosen.get(w.key);
    if (mine) take(w);
    const f = fit(p, w);
    if (mine) put(w, mine.email, mine.fit, mine.pinned);
    notes.push(`${firstOf(p.user.name)} kann am ${dayShort(w.date)} nicht: ${f.ok ? "der Platz ist schon anders vergeben" : f.why}.`);
  }

  /* 4. Zeilen */
  const slots: DraftSlot[] = wants.map((w) => {
    const c = chosen.get(w.key);
    const own = c ? (assigned.get(c.email) || []).find((e) => e.id === `plan-${w.key}`) : undefined;
    if (c) assigned.set(c.email, (assigned.get(c.email) || []).filter((e) => e !== own));
    const list = options(w).slice(0, 6);
    if (c && own) assigned.set(c.email, [...(assigned.get(c.email) || []), own]);
    const candidates: DraftCandidate[] = list.map((x) => ({ email: x.p.user.email.toLowerCase(), name: x.p.user.name, score: Math.round(x.f.score * 10) / 10, reasons: x.f.reasons.slice(0, 2) }));
    const gap = c ? undefined : gaps.get(w.key) || whyNobody(w);
    return {
      id: randomUUID(), key: w.key, siteId: w.site.id, siteName: w.site.name, date: w.date, startTime: w.startTime, endTime: w.endTime, source: w.source, demandId: w.demandId,
      ...(c ? { email: c.email, name: byEmail.get(c.email)?.user.name, why: [c.fit.reasons[0], w.every === 2 && !c.pinned ? "alle zwei Wochen" : ""].filter(Boolean).join(", ") } : {}),
      ...(gap ? { gap } : {}),
      ...(c?.fit.warn ? { warn: c.fit.warn } : {}),
      candidates,
    };
  });

  const old = input.draftId ? await getDraft(company.id, input.draftId) : null;
  const draft: PlanDraft = {
    id: old?.id || input.draftId || randomUUID(),
    companyId: company.id,
    from,
    to,
    scope: "woche",
    siteIds: sites.map((s) => s.id),
    slots,
    summary: weekSummary(slots, sites.map((s) => s.name), from, to),
    mode: "regeln",
    status: "entwurf",
    createdBy: input.createdBy.toLowerCase(),
    createdAt: old?.createdAt || new Date().toISOString(),
    order,
    pins,
    notes: [...new Set(notes)],
  };
  await saveDraft(draft);
  return draft;
}

const de = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
const list = (names: string[]) => (names.length <= 2 ? names.join(" und ") : `${names.length} Objekte`);

function weekSummary(slots: DraftSlot[], sites: string[], from: string, to: string): string {
  const where = list(sites);
  if (!slots.length) return `Für ${where} ist vom ${de(from)} bis ${de(to)} nichts mehr zu planen.`;
  const open = slots.filter((s) => !s.email).length, people = new Set(slots.filter((s) => s.email).map((s) => s.email)).size;
  return `${where}, ${de(from)} bis ${de(to)}: ${slots.length} ${slots.length === 1 ? "Einsatz" : "Einsätze"}${people ? ` für ${people} ${people === 1 ? "Person" : "Personen"}` : ""}${open ? `, ${open === 1 ? "eine Lücke" : `${open} Lücken`}` : ""}.`;
}

/* ── Ändern ──────────────────────────────────────────────────────────── */

/** Eine Zeile von Hand ändern (Person, Zeit, entfernen) und neu rechnen: Der Rest des Plans passt sich an. */
export async function editWeekPlan(company: Company, draftId: string, change: { key: string } & SlotPin, by: string, opts: { today?: string; now?: string } = {}): Promise<PlanDraft | { error: string }> {
  const draft = await getDraft(company.id, draftId);
  if (!draft?.order) return { error: "Diesen Vorschlag gibt es nicht mehr." };
  if (draft.status !== "entwurf") return { error: "Dieser Vorschlag ist schon eingetragen oder verworfen." };
  if (!draft.slots.some((s) => s.key === change.key)) return { error: "Diese Zeile gibt es nicht mehr." };
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if ((change.startTime && !time.test(change.startTime)) || (change.endTime && !time.test(change.endTime))) return { error: "Die Uhrzeit stimmt nicht." };
  const before = draft.pins?.[change.key] || {};
  const pin: SlotPin = { ...before, ...(change.email !== undefined ? { email: change.email } : {}), ...(change.startTime ? { startTime: change.startTime } : {}), ...(change.endTime ? { endTime: change.endTime } : {}), ...(change.removed ? { removed: true } : {}) };
  if (pin.startTime && pin.endTime && pin.startTime === pin.endTime) return { error: "Beginn und Ende sind gleich." };
  return buildWeekPlan({ company, order: draft.order, createdBy: by, draftId, pins: { ...(draft.pins || {}), [change.key]: pin }, notes: keptNotes(draft), ...opts });
}

/** Per Satz nachbessern. `null`: Der Satz war keine Änderung am Plan. */
export async function amendWeekPlan(company: Company, draftId: string, text: string, ctx: { today: string; people: PersonRef[]; sites: SiteRef[] }, by: string, opts: { now?: string } = {}): Promise<{ draft: PlanDraft } | { ask: string } | { error: string } | null> {
  const draft = await getDraft(company.id, draftId);
  if (!draft?.order || draft.status !== "entwurf") return null;
  const read = readWeekOrder(text, ctx, draft.order);
  if (read.ask) return { ask: read.ask };
  if (!read.found.length) return null;
  // Wer jetzt ausgenommen ist, verliert auch die Zeilen, die von Hand auf ihn gelegt waren.
  const pins = Object.fromEntries(Object.entries(draft.pins || {}).map(([k, p]) => [k, p.email && read.order.without.includes(p.email.toLowerCase()) ? { ...p, email: undefined } : p]));
  return { draft: await buildWeekPlan({ company, order: read.order, createdBy: by, draftId, pins, notes: keptNotes(draft), today: ctx.today, ...opts }) };
}

/** Hinweise von außen (Wetter) bleiben beim Neurechnen stehen; alles andere schreibt der Lauf neu. */
const keptNotes = (d: PlanDraft) => (d.notes || []).filter((n) => /gemeldet|Glätte/.test(n));

/* ── Die Karte im Gespräch ───────────────────────────────────────────── */

export type WeekRow = { key: string; site: string; startTime: string; endTime: string; email?: string; name?: string; why?: string; gap?: string; warn?: string; options: { email: string; name: string; why: string }[] };
export type WeekDay = { date: string; label: string; rows: WeekRow[] };
export type WeekCard = { id: string; status: PlanDraft["status"]; from: string; to: string; title: string; days: WeekDay[]; total: number; open: number; notes: string[]; created?: number };
export type WeekShow = { kind: "weekplan"; plan: WeekCard };

export function weekCard(draft: PlanDraft, siteNames: string[]): WeekCard {
  const days = new Map<string, WeekRow[]>();
  for (const s of draft.slots) {
    const row: WeekRow = {
      key: s.key || s.id, site: s.siteName, startTime: s.startTime, endTime: s.endTime,
      ...(s.email ? { email: s.email, name: s.name, why: s.why } : { gap: s.gap || "Niemand frei." }),
      ...(s.warn ? { warn: s.warn } : {}),
      options: s.candidates.map((c) => ({ email: c.email.toLowerCase(), name: c.name, why: c.reasons[0] || "" })),
    };
    days.set(s.date, [...(days.get(s.date) || []), row]);
  }
  return {
    id: draft.id, status: draft.status, from: draft.from, to: draft.to,
    title: list(siteNames),
    days: [...days.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, rows]) => ({ date, label: dayShort(date), rows })),
    total: draft.slots.length, open: draft.slots.filter((s) => !s.email).length, notes: draft.notes || [],
    ...(draft.createdEntries ? { created: draft.createdEntries.length } : {}),
  };
}

/** Der ganze Vorschlag als Text: für das Vorlesen, den Verlauf und Apps, die die Karte noch nicht kennen. */
export function weekWords(draft: PlanDraft): { reply: string; intro: string } {
  const open = draft.slots.filter((s) => !s.email).length;
  const intro = !draft.slots.length ? draft.summary : `${draft.summary}${open ? "" : " Alles besetzt."} Gib frei oder ändere, was nicht passt.`;
  const many = new Set(draft.slots.map((s) => s.siteName)).size > 1;
  const lines = draft.slots.map((s) => `${dayShort(s.date)} ${s.startTime}–${s.endTime}${many ? ` ${s.siteName}` : ""}: ${s.email ? `${firstOf(s.name || "")}${s.why ? ` (${s.why})` : ""}` : `offen. ${s.gap || ""}`}`);
  return { intro, reply: [intro, ...lines, ...(draft.notes || [])].join("\n") };
}
