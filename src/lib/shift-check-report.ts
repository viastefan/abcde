/**
 * Schicht-Bestätigung für die Leitung (Stefan, 30.12.2026, L3 bis L5): aus den gespeicherten Daten einer
 * beendeten Schicht ein Ergebnis, „Alles passt" oder eine Liste kurzer Sätze, in vier Sprachen.
 *
 * Feste Regeln, kein Sprachmodell. Ein Hinweis kürzt nichts und gibt nichts frei (wie lib/shift-check.ts).
 * Nie Lohn, nie Koordinaten. Freitext, der nach Krankheit, Unfall oder Geld klingt, wird weggelassen.
 */
import { distanceMeters, matchSite } from "./geo";
import type { Lang } from "./i18n/core";
import { berlinDateStr, berlinWallMs } from "./planist";
import { checkShift, type ShiftCheck } from "./shift-check";
import { detectSick } from "./sick-detect";
import { breakMsTotal, netMs, taskProgress, type Complaint, type GeoPoint, type JobSite, type MaterialOrder, type ScheduleEntry, type Shift, type Task } from "./types";

/** So viele Minuten früher, später oder länger gelten noch als „wie geplant". */
export const REPORT_TOLERANCE_MIN = 10;

/** `away` schreibt api/shifts/livepos, `earlyReason` kommt beim Beenden mit. */
export type ReportShift = Shift & { away?: { at: string; distanceM: number }[]; earlyReason?: string };
export type ReportNote = { authorEmail: string; kind: string; text: string; createdAt: string; writtenAt?: string; hiddenAt?: string; ref?: { type?: string; id?: string } };

export type ReportContext = {
  sites?: JobSite[];
  plan: ScheduleEntry[];
  /** Alle Schichten derselben Person bei dieser Firma. */
  others: Shift[];
  tasks?: Task[];
  complaints?: Complaint[];
  materials?: MaterialOrder[];
  notes?: ReportNote[];
};

export type ReportCode =
  | "start.ok" | "start.far" | "start.released" | "start.unknown" | "end.ok" | "end.far" | "end.unknown" | "loc.fake" | "away"
  | "plan.none" | "plan.time" | "early.start" | "late.start" | "early.end" | "late.end"
  | "pause" | "pause.none" | "pause.missing" | "overlap" | "long" | "jump" | "offline" | "lateEntry"
  | "fixed" | "confirmed"
  | "complaint" | "damage" | "special" | "note" | "material" | "tasks.all" | "tasks.open" | "story";
/** finding = bitte ansehen · note = gut zu wissen · fact = nur fürs Protokoll. */
export type ReportItem = { code: ReportCode; level: "finding" | "note" | "fact"; n?: number; m?: number; text?: string; extra?: string };
/** Eine Zeile der Bestätigung für das Schicht-Blatt: worum es geht, wie es steht, der Satz. */
export type ReportLine = { area: "ort" | "zeit" | "pause" | "aufgaben" | "meldung"; level: ReportItem["level"]; text: string };
export type ReportText = { title: string; findings: string[]; notes: string[]; facts: string[]; sentence: string };
/** Erweitert die bisherige Prüfung: `verdict` und `points` bleiben für die Apps, wie sie waren. */
export type ShiftReport = ShiftCheck & { ok: boolean; items: ReportItem[]; texts: Record<Lang, ReportText> };

const HEALTH = /krank|fieber|grippe|schmerz|\bweh\b|verletz|unfall|arzt|ärzt|krankenhaus|\bübel\b|schwanger|kreislauf|schwind[el]|migräne|\bsick\b|\bill\b|\bpain|injur|accident|doctor|\bhurt\b|chor[ayo]|\bból|boli\b|lekarz|wypad|болен|больн|болит|боль|врач|травм|авари/i;
const MONEY = /lohn|gehalt|€|\beuro\b|salary|wage|wypłat|зарплат/i;

/** Freitext nur, wenn er weder Gesundheit noch Geld berührt, und nie abgeschnitten (zu lang: weglassen). */
function safeText(v: unknown, max = 90): string | undefined {
  const t = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  return t && t.length <= max && !HEALTH.test(t) && !MONEY.test(t) && !detectSick(t) ? t : undefined;
}

/** Die fertigen Antworten von „Früher fertig. Was war los?" (api/shifts speichert nur die Kennung). */
const REASONS: Record<string, Record<Lang, string>> = {
  fertig: { de: "Alles war fertig", en: "Everything was done", pl: "Wszystko było zrobione", ru: "Всё было готово" },
  abgebrochen: { de: "Abgebrochen", en: "Stopped early", pl: "Przerwane", ru: "Работа прервана" },
  abgeloest: { de: "Wurde abgelöst", en: "Was relieved", pl: "Ktoś przejął zmianę", ru: "Сменил коллега" },
  anderes: { de: "Anderes", en: "Other", pl: "Inny", ru: "Другое" },
};

const low = (s?: string) => (s || "").trim().toLowerCase();
const clock = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const slack = (g: GeoPoint) => Math.min(g.accuracy ?? 0, 300);

/** Der geplante Einsatz zur Schicht: gleicher Tag, gleiches Objekt, nächster Beginn. */
export function plannedFor(shift: Pick<Shift, "startAt" | "label">, plan: ScheduleEntry[]): { from: number; to: number; entry: ScheduleEntry } | null {
  const from = Date.parse(shift.startAt);
  const day = berlinDateStr(shift.startAt);
  const entry = plan
    .filter((e) => e.date === day && low(e.label || e.title) === low(shift.label))
    .sort((a, b) => Math.abs(berlinWallMs(a.date, a.startTime) - from) - Math.abs(berlinWallMs(b.date, b.startTime) - from))[0];
  if (!entry) return null;
  const start = berlinWallMs(entry.date, entry.startTime);
  let to = entry.endTime ? berlinWallMs(entry.date, entry.endTime) : 0;
  if (to && to <= start) to += 86_400_000;
  return { from: start, to, entry };
}

function collect(s: ReportShift, ctx: ReportContext): ReportItem[] {
  const out: ReportItem[] = [];
  const add = (code: ReportCode, level: ReportItem["level"], more: Omit<ReportItem, "code" | "level"> = {}) => out.push({ code, level, ...more });
  const from = Date.parse(s.startAt);
  const to = s.endAt ? Date.parse(s.endAt) : Date.now();
  const until = to + 10 * 60_000;
  const inside = (iso: string) => Date.parse(iso) >= from && Date.parse(iso) <= until;
  const person = low(s.userEmail);

  // Ort
  const site = matchSite(ctx.sites, s.label);
  const placed = site && (site.lat || site.lng) ? site : null;
  if (!s.lateEntry && !s.correctsShiftId) {
    for (const [geo, side] of [[s.startGeo, "start"], [s.endGeo, "end"]] as const) {
      if (!geo || !placed) { add(`${side}.unknown`, "note"); continue; }
      const d = Math.round(distanceMeters(geo, placed));
      const far = d - slack(geo) > placed.radiusM;
      if (side === "start" && s.farStart) add("start.released", "finding", { n: Math.round(s.farStart.distanceM ?? d), extra: safeText(s.farStart.byName, 60) });
      else if (far) add(`${side}.far`, "finding", { n: d, m: placed.radiusM });
      else add(`${side}.ok`, "fact");
    }
    if (s.startGeo?.simulated || s.endGeo?.simulated) add("loc.fake", "finding");
  }
  for (const a of s.away || []) add("away", "finding", { n: a.distanceM, text: clock(a.at) });

  // Plan gegen tatsächliche Zeit
  const planned = plannedFor(s, ctx.plan);
  const reason = s.earlyReason && (REASONS[s.earlyReason] ? s.earlyReason : safeText(s.earlyReason, 200));
  let endedEarly = false;
  if (planned) {
    add("plan.time", "fact", { text: planned.entry.startTime, extra: planned.entry.endTime });
    const early = Math.round((planned.from - from) / 60_000);
    if (early > REPORT_TOLERANCE_MIN) add("early.start", "finding", { n: early });
    if (-early > REPORT_TOLERANCE_MIN) add("late.start", "finding", { n: -early });
    if (planned.to && s.endAt) {
      const before = Math.round((planned.to - to) / 60_000);
      if (before > REPORT_TOLERANCE_MIN) { endedEarly = true; add("early.end", "finding", { n: before, text: reason }); }
      if (-before > REPORT_TOLERANCE_MIN) add("late.end", "finding", { n: -before });
    }
  } else add("plan.none", "note");
  if (!endedEarly && reason) add("early.end", "finding", { text: reason });

  // Pausen und übrige Regeln der bisherigen Prüfung
  const pause = Math.round(breakMsTotal(s) / 60_000);
  add(pause ? "pause" : "pause.none", "fact", pause ? { n: pause } : {});
  for (const p of checkShift(s, { sites: ctx.sites, plan: ctx.plan, others: ctx.others }).points) {
    if (p.code === "zeit.pause") add("pause.missing", "finding", { n: p.n });
    else if (p.code === "zeit.doppelt") add("overlap", "finding");
    else if (p.code === "zeit.lang") add("long", "finding", { n: p.n });
    else if (p.code === "zeit.sprung") add("jump", "finding", { n: p.n });
  }
  // Von der Leitung zurückgeschickt und von der Person geändert oder bestätigt (lib/time-fix.ts): sieht sich immer ein Mensch an.
  const fix = s.timeFixes?.[s.timeFixes.length - 1];
  if (fix && s.approval?.status !== "zurueck") add(fix.changed ? "fixed" : "confirmed", "finding", { text: `${clock(fix.startAt)}–${clock(fix.endAt)}`, ...(fix.breakMinutes ? { n: fix.breakMinutes } : {}) });
  if (s.offline) add("offline", "note");
  if (s.lateEntry) add("lateEntry", "note");

  // Meldungen während der Schicht
  for (const c of ctx.complaints || []) {
    if (!inside(c.createdAt) || !(low(c.fromEmail) === person || (s.label && low(c.siteName) === low(s.label)))) continue;
    add("complaint", "finding", { text: safeText(c.room, 40), extra: safeText(c.text) });
  }
  for (const n of ctx.notes || []) {
    const mine = n.ref?.type === "schicht" && n.ref.id ? n.ref.id === s.id : low(n.authorEmail) === person && inside(n.writtenAt || n.createdAt);
    if (!mine || n.hiddenAt) continue;
    const code = n.kind === "schaden" ? "damage" : n.kind === "besonderheit" ? "special" : "note";
    add(code, code === "note" ? "note" : "finding", { text: safeText(n.text) });
  }
  for (const m of ctx.materials || []) {
    if (low(m.userEmail) !== person || !inside(m.createdAt)) continue;
    add("material", "note", { text: safeText(m.items.map((i) => i.label).join(", ")) });
  }
  if (s.story?.length) add("story", "fact", { n: s.story.length });

  // Aufgaben dieses Tages an diesem Objekt
  const day = berlinDateStr(s.startAt);
  const mine = (ctx.tasks || []).filter((t) => t.date === day && low(t.forEmail) === person && low(t.siteName) === low(s.label));
  if (mine.length) {
    const done = mine.filter((t) => taskProgress(t).complete).length;
    add(done === mine.length ? "tasks.all" : "tasks.open", done === mine.length ? "note" : "finding", { n: done, m: mine.length });
    // Gemeldete Schäden an Aufgaben-Bereichen.
    for (const t of mine) for (const a of t.areas) for (const n of a.notes || []) {
      if (n.kind === "schaden" && low(n.byEmail) === person && inside(n.at)) add("damage", "finding", { text: safeText(n.text) });
    }
  }
  return out;
}

const far = (m: number, lang: Lang) => (m >= 1000 ? `${(m / 1000).toLocaleString(lang === "en" ? "en-GB" : lang === "de" ? "de-DE" : lang === "pl" ? "pl-PL" : "ru-RU", { maximumFractionDigits: 1 })} ${lang === "ru" ? "км" : "km"}` : `${m} ${lang === "ru" ? "м" : "m"}`);
const tail = (t?: string) => (t ? `: ${t}` : "");

type Say = (i: ReportItem, f: (m: number) => string) => string;
const SAY: Record<Lang, Record<ReportCode, Say>> = {
  de: {
    "start.ok": () => "Am Objekt angefangen", "start.far": (i, f) => `Start ${f(i.n!)} vom Objekt entfernt`, "start.released": (i, f) => `Start ${f(i.n!)} entfernt, freigegeben${i.extra ? ` von ${i.extra}` : ""}`, "start.unknown": () => "Standort beim Start nicht geprüft",
    "end.ok": () => "Am Objekt beendet", "end.far": (i, f) => `Ende ${f(i.n!)} vom Objekt entfernt`, "end.unknown": () => "Standort beim Ende nicht geprüft", "loc.fake": () => "Künstlicher Standort gemeldet", away: (i, f) => `Nicht am Objekt um ${i.text}, ${f(i.n!)}`,
    "plan.none": () => "Kein Einsatz im Plan", "plan.time": (i) => `Geplant ${i.text}${i.extra ? `–${i.extra}` : ""} Uhr`, "early.start": (i) => `${i.n} min früher angefangen`, "late.start": (i) => `${i.n} min später angefangen`, "early.end": (i) => `${i.n ? `${i.n} min früher beendet` : "Früher beendet"}${i.text ? `. Grund: ${i.text}` : ""}`, "late.end": (i) => `${i.n} min länger als geplant`,
    pause: (i) => `${i.n} min Pause`, "pause.none": () => "Keine Pause", "pause.missing": (i) => `Weniger als ${i.n} min Pause`, overlap: () => "Überschneidet sich mit einer anderen Schicht", long: () => "Mehr als 10 Stunden Arbeit", jump: (i) => `${i.n} km in zu kurzer Zeit`, offline: () => "Ohne Netz erfasst", lateEntry: () => "Nachgetragen", fixed: (i) => `Zeit korrigiert, vorher ${i.text}${i.n ? ` mit ${i.n} min Pause` : ""}`, confirmed: () => "Nach Rückfrage bestätigt",
    complaint: (i) => `Beanstandung${i.text ? ` (${i.text})` : ""}${tail(i.extra)}`, damage: (i) => `Schaden gemeldet${tail(i.text)}`, special: (i) => `Besonderes gemeldet${tail(i.text)}`, note: (i) => `Notiz${tail(i.text)}`, material: (i) => `Material gemeldet${tail(i.text)}`,
    "tasks.all": (i) => `Aufgaben ${i.n} von ${i.m} erledigt`, "tasks.open": (i) => `Aufgaben ${i.n} von ${i.m} erledigt`, story: (i) => `Momente festgehalten: ${i.n}`,
  },
  en: {
    "start.ok": () => "Started on site", "start.far": (i, f) => `Started ${f(i.n!)} away from the site`, "start.released": (i, f) => `Started ${f(i.n!)} away, approved${i.extra ? ` by ${i.extra}` : ""}`, "start.unknown": () => "Start location not checked",
    "end.ok": () => "Ended on site", "end.far": (i, f) => `Ended ${f(i.n!)} away from the site`, "end.unknown": () => "End location not checked", "loc.fake": () => "Simulated location reported", away: (i, f) => `Off site at ${i.text}, ${f(i.n!)}`,
    "plan.none": () => "Not in the plan", "plan.time": (i) => `Planned ${i.text}${i.extra ? `–${i.extra}` : ""}`, "early.start": (i) => `Started ${i.n} min early`, "late.start": (i) => `Started ${i.n} min late`, "early.end": (i) => `${i.n ? `Ended ${i.n} min early` : "Ended early"}${i.text ? `. Reason: ${i.text}` : ""}`, "late.end": (i) => `${i.n} min longer than planned`,
    pause: (i) => `${i.n} min break`, "pause.none": () => "No break", "pause.missing": (i) => `Less than ${i.n} min break`, overlap: () => "Overlaps another shift", long: () => "More than 10 hours of work", jump: (i) => `${i.n} km in too little time`, offline: () => "Recorded offline", lateEntry: () => "Added afterwards", fixed: (i) => `Time corrected, was ${i.text}${i.n ? ` with ${i.n} min break` : ""}`, confirmed: () => "Confirmed after a query",
    complaint: (i) => `Complaint${i.text ? ` (${i.text})` : ""}${tail(i.extra)}`, damage: (i) => `Damage reported${tail(i.text)}`, special: (i) => `Incident on site reported${tail(i.text)}`, note: (i) => `Note${tail(i.text)}`, material: (i) => `Supplies reported${tail(i.text)}`,
    "tasks.all": (i) => `Tasks done: ${i.n} of ${i.m}`, "tasks.open": (i) => `Tasks done: ${i.n} of ${i.m}`, story: (i) => `Moments recorded: ${i.n}`,
  },
  pl: {
    "start.ok": () => "Start na obiekcie", "start.far": (i, f) => `Start ${f(i.n!)} od obiektu`, "start.released": (i, f) => `Start ${f(i.n!)} od obiektu, za zgodą${i.extra ? `: ${i.extra}` : ""}`, "start.unknown": () => "Lokalizacja na starcie niesprawdzona",
    "end.ok": () => "Koniec na obiekcie", "end.far": (i, f) => `Koniec ${f(i.n!)} od obiektu`, "end.unknown": () => "Lokalizacja na koniec niesprawdzona", "loc.fake": () => "Zgłoszono sztuczną lokalizację", away: (i, f) => `Poza obiektem o ${i.text}, ${f(i.n!)}`,
    "plan.none": () => "Brak zmiany w planie", "plan.time": (i) => `Plan ${i.text}${i.extra ? `–${i.extra}` : ""}`, "early.start": (i) => `Start ${i.n} min za wcześnie`, "late.start": (i) => `Start ${i.n} min później`, "early.end": (i) => `${i.n ? `Koniec ${i.n} min wcześniej` : "Wcześniejszy koniec"}${i.text ? `. Powód: ${i.text}` : ""}`, "late.end": (i) => `${i.n} min dłużej niż w planie`,
    pause: (i) => `${i.n} min przerwy`, "pause.none": () => "Bez przerwy", "pause.missing": (i) => `Mniej niż ${i.n} min przerwy`, overlap: () => "Nakłada się z inną zmianą", long: () => "Ponad 10 godzin pracy", jump: (i) => `${i.n} km w zbyt krótkim czasie`, offline: () => "Zapisane bez sieci", lateEntry: () => "Dopisane później", fixed: (i) => `Czas poprawiony, wcześniej ${i.text}${i.n ? ` z przerwą ${i.n} min` : ""}`, confirmed: () => "Potwierdzone po pytaniu",
    complaint: (i) => `Reklamacja${i.text ? ` (${i.text})` : ""}${tail(i.extra)}`, damage: (i) => `Zgłoszona szkoda${tail(i.text)}`, special: (i) => `Zgłoszenie z obiektu${tail(i.text)}`, note: (i) => `Notatka${tail(i.text)}`, material: (i) => `Zgłoszony materiał${tail(i.text)}`,
    "tasks.all": (i) => `Zadania: ${i.n} z ${i.m}`, "tasks.open": (i) => `Zadania: ${i.n} z ${i.m}`, story: (i) => `Zapisane momenty: ${i.n}`,
  },
  ru: {
    "start.ok": () => "Начало на объекте", "start.far": (i, f) => `Начало в ${f(i.n!)} от объекта`, "start.released": (i, f) => `Начало в ${f(i.n!)} от объекта, разрешено${i.extra ? `: ${i.extra}` : ""}`, "start.unknown": () => "Место начала не проверено",
    "end.ok": () => "Конец на объекте", "end.far": (i, f) => `Конец в ${f(i.n!)} от объекта`, "end.unknown": () => "Место окончания не проверено", "loc.fake": () => "Устройство сообщает поддельную геопозицию", away: (i, f) => `Вне объекта в ${i.text}, ${f(i.n!)}`,
    "plan.none": () => "Нет смены в плане", "plan.time": (i) => `По плану ${i.text}${i.extra ? `–${i.extra}` : ""}`, "early.start": (i) => `Начало на ${i.n} мин раньше`, "late.start": (i) => `Начало на ${i.n} мин позже`, "early.end": (i) => `${i.n ? `Конец на ${i.n} мин раньше` : "Закончено раньше"}${i.text ? `. Причина: ${i.text}` : ""}`, "late.end": (i) => `На ${i.n} мин дольше плана`,
    pause: (i) => `Перерыв ${i.n} мин`, "pause.none": () => "Без перерыва", "pause.missing": (i) => `Перерыв меньше ${i.n} мин`, overlap: () => "Пересекается с другой сменой", long: () => "Больше 10 часов работы", jump: (i) => `${i.n} км за слишком короткое время`, offline: () => "Записано без сети", lateEntry: () => "Добавлено позже", fixed: (i) => `Время исправлено, было ${i.text}${i.n ? `, перерыв ${i.n} мин` : ""}`, confirmed: () => "Подтверждено после уточнения",
    complaint: (i) => `Рекламация${i.text ? ` (${i.text})` : ""}${tail(i.extra)}`, damage: (i) => `Сообщено о повреждении${tail(i.text)}`, special: (i) => `Сообщение с объекта${tail(i.text)}`, note: (i) => `Заметка${tail(i.text)}`, material: (i) => `Заявка на материал${tail(i.text)}`,
    "tasks.all": (i) => `Задачи: ${i.n} из ${i.m}`, "tasks.open": (i) => `Задачи: ${i.n} из ${i.m}`, story: (i) => `Отмечено моментов: ${i.n}`,
  },
};

const TITLE: Record<Lang, { ok: string; open: string; look: (n: number) => string }> = {
  de: { ok: "Alles passt", open: "Nichts Auffälliges", look: (n) => (n === 1 ? "1 Auffälligkeit" : `${n} Auffälligkeiten`) },
  en: { ok: "All good", open: "Nothing unusual", look: (n) => (n === 1 ? "1 thing to check" : `${n} things to check`) },
  pl: { ok: "Wszystko się zgadza", open: "Nic szczególnego", look: (n) => `Do sprawdzenia: ${n}` },
  ru: { ok: "Всё в порядке", open: "Ничего необычного", look: (n) => `Проверить: ${n}` },
};

/** Bei diesen Hinweisen wurde etwas nicht geprüft: dann heißt es nicht „Alles passt". */
const UNCHECKED: ReportCode[] = ["start.unknown", "end.unknown", "plan.none", "lateEntry"];

export function buildShiftReport(shift: ReportShift, ctx: ReportContext): ShiftReport {
  const base = checkShift(shift, { sites: ctx.sites, plan: ctx.plan, others: ctx.others });
  const items = collect(shift, ctx);
  const findings = items.filter((i) => i.level === "finding");
  const unchecked = items.some((i) => UNCHECKED.includes(i.code));
  const texts = {} as Record<Lang, ReportText>;
  for (const lang of Object.keys(SAY) as Lang[]) {
    const word = (i: ReportItem) => (i.code === "early.end" && i.text && REASONS[i.text] ? { ...i, text: REASONS[i.text][lang] } : i);
    const say = (level: ReportItem["level"]) => items.filter((i) => i.level === level).map((i) => SAY[lang][i.code](word(i), (m) => far(m, lang)));
    const found = say("finding");
    const title = found.length ? TITLE[lang].look(found.length) : unchecked ? TITLE[lang].open : TITLE[lang].ok;
    // Ein Satz für die Nachricht an die Leitung.
    const sentence = found.length ? `${found[0]}${found.length > 1 ? `, ${TITLE[lang].look(found.length)}` : ""}.` : `${title}.`;
    texts[lang] = { title, findings: found, notes: say("note"), facts: say("fact"), sentence };
  }
  return { ...base, verdict: findings.length || base.verdict === "ansehen" ? "ansehen" : "passt", ok: !findings.length, items, texts };
}

/** Arbeitszeit in Minuten, für Antworten über die Schicht. */
export const reportMinutes = (s: Shift) => Math.round(netMs(s) / 60_000);

const AREA: Partial<Record<ReportCode, ReportLine["area"]>> = {
  "start.ok": "ort", "start.far": "ort", "start.released": "ort", "start.unknown": "ort", "end.ok": "ort", "end.far": "ort", "end.unknown": "ort", "loc.fake": "ort", away: "ort", jump: "ort",
  pause: "pause", "pause.none": "pause", "pause.missing": "pause", "tasks.all": "aufgaben", "tasks.open": "aufgaben",
  complaint: "meldung", damage: "meldung", special: "meldung", note: "meldung", material: "meldung", story: "meldung",
};
const RANK: Record<ReportItem["level"], number> = { finding: 0, fact: 1, note: 2 };

/** Dieselben Sätze wie in `texts`, aber einzeln und mit Thema: Auffälliges zuerst. Nur für das Blatt einer Schicht, nicht für Listen. */
export function reportLines(report: ShiftReport): Record<Lang, ReportLine[]> {
  const out = {} as Record<Lang, ReportLine[]>;
  for (const lang of Object.keys(SAY) as Lang[]) {
    out[lang] = report.items
      .map((i) => ({ area: AREA[i.code] || ("zeit" as const), level: i.level, text: SAY[lang][i.code](i.code === "early.end" && i.text && REASONS[i.text] ? { ...i, text: REASONS[i.text][lang] } : i, (m) => far(m, lang)) }))
      .sort((a, b) => RANK[a.level] - RANK[b.level]);
  }
  return out;
}
