"use client";

import SubFilter from "./SubFilter";
import { useT } from "@/lib/i18n/client";
import { useCallback, useLayoutEffect, useEffect, useMemo, useRef, useState } from "react";
import type { Absence } from "@/lib/types";
import Iris from "./Iris";
import { WordLoader } from "./Logo";
import { useSiteColors } from "@/lib/site-look";
import ObjectIcon from "./ObjectIcon";
import Avatar from "./Avatar";
import Sheet from "./Sheet";
import PreiseSheet from "./PreiseSheet";
import LabelPicker from "./LabelPicker";
import { EmptyState } from "./UiStates";
import { DateInput, TimeInput } from "./TimeField";
import { dayNote } from "@/lib/holidays";

type CalEntry = {
  id: string;
  date: string;
  startTime: string;
  endTime?: string;
  title: string;
  label?: string;
  note?: string;
  seriesId?: string;
};
type Member = { name: string; email: string; entries: CalEntry[] };
type Inspection = { id: string; site: string; byName: string; at: string };
type ViewMode = "tag" | "woche" | "monat";
type Window = { members: Member[]; me: string | null };

function fmtDay(d: string, locale = "de-DE") {
  return new Date(`${d}T12:00:00`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
}

/** Wochen-Titel kurz: „14.–20. Dez." (über Monatsgrenze „28. Dez.–3. Jan."). */
function weekTitle(d: string, locale: string) {
  const base = new Date(`${d}T12:00:00`);
  const mo = new Date(base);
  mo.setDate(base.getDate() - ((base.getDay() + 6) % 7));
  const su = new Date(mo);
  su.setDate(mo.getDate() + 6);
  const m = (x: Date) => x.toLocaleDateString(locale, { month: "short" });
  return mo.getMonth() === su.getMonth() ? `${mo.getDate()}.–${su.getDate()}. ${m(su)}` : `${mo.getDate()}. ${m(mo)}–${su.getDate()}. ${m(su)}`;
}
/** Tages-Titel kurz: „Mo., 14. Dez.". */
function shortDay(d: string, locale: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
}
function addDaysStr(dateStr: string, n: number) {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmtShort(d: string, locale = "de-DE") {
  return new Date(`${d}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
}
function ddmm(d: string) {
  return `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
}
/** Nennt der Satz schon einen Tag? Sonst hängt die Zeile den gewählten an. */
function hasDay(t: string) {
  return /\b(heute|morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|mo|di|mi|do|fr|sa|so|woche|monat)\b|\d{1,2}\.\d{1,2}\./i.test(t);
}
function todayStr() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
}
function monthLabel(ym: string, locale = "de-DE") {
  return new Date(`${ym}-01T12:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" });
}
function shiftMonth(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function mondayOf(dateStr: string) {
  const d = new Date(`${dateStr}T12:00:00`);
  return addDaysStr(dateStr, -((d.getDay() + 6) % 7));
}
/**
 * Lade-Fenster je Monat: Monatserster − 7 Tage bis Folgemonat + 6 Tage
 * (höchstens 45 Tage). Die API deckelt bei 62 Tagen — das alte
 * ±70-Tage-Fenster lief immer in ein 400 (Defekt 12.12.2026).
 */
function windowOf(ym: string) {
  return { from: addDaysStr(`${ym}-01`, -7), to: addDaysStr(`${shiftMonth(ym, 1)}-01`, 6) };
}

/** Ein Eintrag im Tagesfeld: Schicht, Abwesenheit oder Kontrolle. */
type CalItem =
  | { k: "shift"; member: Member; entry: CalEntry; own: boolean }
  | { k: "abs"; a: Absence }
  | { k: "insp"; i: Inspection };
type HoverAt = { items: CalItem[]; date: string; left: number; top?: number; bottom?: number };
function hoursBetween(a: string, b?: string) {
  if (!b) return 0;
  const [ah, am] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  let min = bh * 60 + bm - (ah * 60 + am);
  if (min < 0) min += 24 * 60;
  return min / 60;
}
type TFn = (key: string, vars?: Record<string, string | number>) => string;
const weekdays = (tr: TFn) => tr("cal.weekdays").split(",");
const nEntries = (tr: TFn, n: number) => (n === 1 ? tr("cal.oneEntry") : tr("cal.nEntries", { n }));

/**
 * Kalender (Modernisierung Paket 1, 13.12.2026): Monate, Wochen und Tage
 * wischen, „Heute“-Sprung, Daten fensterweise mit Zwischenspeicher —
 * beim Monatswechsel bleibt das Raster stehen, nur eine kleine Iris
 * zeigt das Nachladen, Nachbarmonate werden vorgeladen. Eigene Einsätze
 * voll, Team-Einsätze ruhig; Tages-Detail als Zeitachse mit Objekt-
 * Icons. Admins legen Einsätze direkt an oder verschieben sie — erst
 * werden die Folgen gezeigt (Hinweise, wer benachrichtigt wird).
 */
export default function TeamCalendar({ mode }: { mode: "team" | "personal" }) {
  const { t: tr, locale } = useT();
  const isTeam = mode === "team";
  // Andere Region gewählt: Feiertage neu zeichnen.
  const [, redraw] = useState(0);
  useEffect(() => {
    const on = () => redraw((n) => n + 1);
    window.addEventListener("schifta:region", on);
    return () => window.removeEventListener("schifta:region", on);
  }, []);
  const [data, setData] = useState<Window>({ members: [], me: null });
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [selectedDay, setSelectedDay] = useState<string>(todayStr());
  const [cursorMonth, setCursorMonth] = useState<string>(todayStr().slice(0, 7));
  const [view, setView] = useState<ViewMode>("monat");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [slideDir, setSlideDir] = useState(0);
  /** Dieselbe Farbe wie das Zeichen des Objekts, überall. */
  const siteColor = useSiteColors();
  const [sheet, setSheet] = useState<null | { kind: "day"; date: string } | { kind: "mine"; date: string } | { kind: "move"; member: Member; entry: CalEntry; /** Aus dem Tages-Fenster geöffnet: dorthin führt der Pfeil zurück. */ from?: string }>(null);
  const [menu, setMenu] = useState<null | MenuAt>(null);
  const [aiText, setAiText] = useState("");
  const [ai, setAi] = useState<null | AiState>(null);
  const [hover, setHover] = useState<null | HoverAt>(null);
  const aiInput = useRef<HTMLInputElement>(null);
  const pressRef = useRef<{ t: number; x: number; y: number } | null>(null);
  const cache = useRef(new Map<string, Window>());
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);

  const fetchWindow = useCallback(
    async (ym: string): Promise<Window | null> => {
      if (!isTeam) {
        const res = await fetch("/api/schedule", { cache: "no-store" }).catch(() => null);
        if (!res?.ok) return null;
        const d = await res.json();
        return { members: [{ name: tr("task.you"), email: "me", entries: d.entries || [] }], me: "me" };
      }
      const { from, to } = windowOf(ym);
      const res = await fetch(`/api/admin/calendar?from=${from}&to=${to}`, { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return null;
      const d = await res.json();
      return { members: d.members || [], me: d.me || null };
    },
    [isTeam],
  );

  const load = useCallback(
    async (ym: string, force = false) => {
      const key = isTeam ? ym : "all";
      const hit = cache.current.get(key);
      if (hit) setData(hit);
      if (hit && !force) return;
      setBusy(true);
      const w = await fetchWindow(ym);
      if (w) {
        cache.current.set(key, w);
        setData(w);
      }
      setBusy(false);
      setLoaded(true);
      // Nachbarmonate leise vorladen — Wischen fühlt sich dann sofort an.
      if (isTeam) {
        for (const n of [shiftMonth(ym, 1), shiftMonth(ym, -1)]) {
          if (!cache.current.has(n)) void fetchWindow(n).then((x) => x && cache.current.set(n, x));
        }
      }
    },
    [fetchWindow, isTeam],
  );

  useEffect(() => {
    void load(cursorMonth);
  }, [load, cursorMonth]);

  useEffect(() => {
    void (async () => {
      const [abs, insp] = await Promise.all([
        fetch("/api/absences", { cache: "no-store" }).catch(() => null),
        isTeam ? fetch("/api/inspections", { cache: "no-store" }).catch(() => null) : Promise.resolve(null),
      ]);
      if (abs?.ok) setAbsences(((await abs.json()).absences || []).filter((a: Absence) => a.status !== "abgelehnt"));
      if (insp?.ok) setInspections((await insp.json()).inspections || []);
    })();
  }, [isTeam]);

  const refresh = () => {
    cache.current.clear();
    void load(cursorMonth, true);
  };

  const entriesByDate = useMemo(() => {
    const map = new Map<string, { member: Member; entry: CalEntry; own: boolean }[]>();
    for (const m of data.members) {
      const own = !isTeam || m.email.toLowerCase() === data.me;
      for (const e of m.entries) {
        const list = map.get(e.date) || [];
        list.push({ member: m, entry: e, own });
        map.set(e.date, list);
      }
    }
    return map;
  }, [data, isTeam]);
  const absenceDays = useMemo(() => {
    const set = new Set<string>();
    for (const a of absences) {
      let d = a.from;
      let guard = 0;
      while (d <= a.to && guard++ < 62) {
        set.add(d);
        d = addDaysStr(d, 1);
      }
    }
    return set;
  }, [absences]);


  /** Alles, was an einem Tag ansteht — eigene Schichten zuerst, dann
      nach Beginn; danach Abwesenheiten und Kontrollen. */
  function itemsFor(date: string): CalItem[] {
    const shifts = (entriesByDate.get(date) || [])
      .slice()
      .sort((a, b) => Number(b.own) - Number(a.own) || a.entry.startTime.localeCompare(b.entry.startTime))
      .map((r) => ({ k: "shift" as const, ...r }));
    const abs = absences.filter((a) => date >= a.from && date <= a.to).map((a) => ({ k: "abs" as const, a }));
    const insp = inspections.filter((i) => i.at.slice(0, 10) === date).map((i) => ({ k: "insp" as const, i }));
    return [...shifts, ...abs, ...insp];
  }
  const inspTime = (i: Inspection) => new Date(i.at).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false });
  /** Pop-up beim Überfahren (nur Maus): alle Fakten zum Eintrag. */
  function showHover(e: React.PointerEvent<HTMLElement>, items: CalItem[], date: string) {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    const left = Math.max(12, Math.min(r.left, window.innerWidth - 312));
    const below = window.innerHeight - r.bottom > 260;
    setHover({ items, date, left, ...(below ? { top: r.bottom + 8 } : { bottom: window.innerHeight - r.top + 8 }) });
  }

  /** Marken der Monatszelle am Handy: Schicht als Strich (eigene voll,
      Team ruhig), Abwesenheit als Ring, Kontrolle als Raute. */
  function dotsFor(date: string): { color: string; own: boolean; kind?: "abs" | "insp" }[] {
    const out: { color: string; own: boolean; kind?: "abs" | "insp" }[] = [];
    const list = (entriesByDate.get(date) || []).slice().sort((a, b) => Number(b.own) - Number(a.own));
    for (const { entry, own } of list) {
      const c = siteColor(entry.label || entry.title);
      if (!out.some((d) => d.color === c)) out.push({ color: c, own });
      if (out.length >= 3) break;
    }
    if (out.length < 3 && absenceDays.has(date)) out.push({ color: "#606162", own: true, kind: "abs" });
    if (out.length < 3 && inspections.some((i) => i.at.slice(0, 10) === date)) out.push({ color: "currentColor", own: true, kind: "insp" });
    return out;
  }

  function pickDay(date: string) {
    setSelectedDay(date);
    setCursorMonth(date.slice(0, 7));
  }
  /** Tippen öffnet beim Admin den Tag im Sheet: Termine sehen, einteilen. */
  /** Der nächste eigene Einsatz nach dem gewählten Tag, für leere Tage. */
  const nextUp = [...entriesByDate.entries()]
    .filter(([d]) => d > selectedDay)
    .flatMap(([, l]) => l.filter((x) => x.own).map((x) => x.entry))
    .sort((x, y) => `${x.date}${x.startTime}`.localeCompare(`${y.date}${y.startTime}`))[0];

  function tapDay(date: string) {
    pickDay(date);
    // Alle Konten (15.12.2026, Stefan): Ein Tipp auf einen Tag öffnet ihn.
    // Leitung: einteilen; Team-Mitglied: eigener Tag mit Urlaub/Krank.
    setSheet({ kind: isTeam ? "day" : "mine", date });
  }
  // Plus → „Planen": der gewählte Tag geht gleich zum Einteilen auf.
  useEffect(() => {
    const on = () => {
      if (isTeam) setSheet({ kind: "day", date: selectedDay });
    };
    window.addEventListener("schifta:cal-new", on);
    return () => window.removeEventListener("schifta:cal-new", on);
  }, [isTeam, selectedDay]);
  /** Halten (~450 ms) öffnet das Kontextmenü wie unter iOS. */
  function pressStart(e: React.PointerEvent<HTMLButtonElement>, date: string) {
    if (!isTeam || (e.pointerType === "mouse" && e.button !== 0)) return;
    const el = e.currentTarget;
    const x = e.clientX;
    const y = e.clientY;
    const t = window.setTimeout(() => {
      pressRef.current = null;
      suppressClickRef.current = true;
      window.setTimeout(() => (suppressClickRef.current = false), 450);
      navigator.vibrate?.(10);
      openMenu(el, date);
    }, 450);
    pressRef.current = { t, x, y };
  }
  function pressMove(e: React.PointerEvent) {
    const p = pressRef.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) pressEnd();
  }
  function pressEnd() {
    if (pressRef.current) window.clearTimeout(pressRef.current.t);
    pressRef.current = null;
  }
  function openMenu(el: HTMLElement, date: string) {
    const r = el.getBoundingClientRect();
    pickDay(date);
    const dot = el.querySelector("span");
    const d = dot?.getBoundingClientRect() || r;
    setMenu({ date, x: r.left + r.width / 2, y: r.bottom, cy: d.top + d.height / 2, size: d.width, today: date === todayStr() });
  }

  /** KI-Zeile: Satz an Iris, Vorschläge kommen als Karte zum Bestätigen. */
  /** shown: was in der Karte als Frage steht (bei „Automatisch“ der kurze Satz in der Sprache der Person). */
  async function askAi(raw: string, auto = false, shown?: string) {
    const text = raw.trim();
    const askLabel = shown || text;
    if (!text || ai?.busy) return;
    const full = auto || hasDay(text) ? text : `${text} am ${ddmm(selectedDay)}`;
    setAi({ busy: true, ask: askLabel });
    const res = await fetch("/api/ai/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: full }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) return setAi({ ask: askLabel, error: true, reply: d.error || tr("common.tryAgain") });
    setAiText("");
    setAi({
      ask: askLabel,
      reply: d.reply || tr("cal.done"),
      pendingId: typeof d.pendingId === "string" ? d.pendingId : undefined,
      pending: Array.isArray(d.pending) ? d.pending : undefined,
      upgrade: Boolean(d.upgrade),
    });
    if (Array.isArray(d.actions) && d.actions.length) refresh();
  }
  function autoPlan(date: string, scope: "tag" | "woche") {
    const from = scope === "woche" ? mondayOf(date) : date;
    const to = scope === "woche" ? addDaysStr(from, 6) : date;
    const span = from === to ? `am ${ddmm(from)}` : `vom ${ddmm(from)} bis ${ddmm(to)}`;
    void askAi(
      `Teile das Team ${span} automatisch ein: alle Objekte mit Bedarf abdecken, Abwesenheiten und Verfügbarkeiten beachten, fair verteilen, keine Doppelbelegung. Lege die Einsätze an und schreib zu jedem kurz die Besonderheiten dazu.`,
      true,
      from === to ? tr("cal.autoAskDay", { date: ddmm(from) }) : tr("cal.autoAskRange", { from: ddmm(from), to: ddmm(to) }),
    );
  }
  async function confirmAi(yes: boolean) {
    if (!ai?.pendingId) return;
    const pendingId = ai.pendingId;
    if (!yes) {
      setAi(null);
      void fetch("/api/ai/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cancel: true, pendingId }) }).catch(() => null);
      return;
    }
    setAi({ ...ai, busy: true });
    const res = await fetch("/api/ai/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true, pendingId }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setAi({ ask: ai.ask, reply: res?.ok ? d.reply || tr("cal.assigned") : d.error || tr("wages.failed"), error: !res?.ok, done: Boolean(res?.ok) });
    if (res?.ok) {
      refresh();
      window.dispatchEvent(new Event("schifta:shifts-changed"));
    }
  }
  function goToday() {
    const t = todayStr();
    setSlideDir(t < selectedDay ? -1 : 1);
    pickDay(t);
  }
  function step(dir: 1 | -1) {
    setSlideDir(dir);
    if (view === "monat") setCursorMonth((m) => shiftMonth(m, dir));
    else pickDay(addDaysStr(selectedDay, dir * (view === "woche" ? 7 : 1)));
  }
  function onSwipeDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    swipeRef.current = { x: e.clientX, y: e.clientY };
  }
  function onSwipeUp(e: React.PointerEvent) {
    const s = swipeRef.current;
    swipeRef.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      suppressClickRef.current = true;
      window.setTimeout(() => (suppressClickRef.current = false), 350);
      step(dx < 0 ? 1 : -1);
    }
  }

  const monthCells = useMemo(() => {
    const first = `${cursorMonth}-01`;
    const start = mondayOf(first);
    const [y, m] = cursorMonth.split("-").map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const offset = Math.round((new Date(`${first}T12:00:00`).getTime() - new Date(`${start}T12:00:00`).getTime()) / 86400000);
    const weeks = Math.ceil((offset + daysInMonth) / 7);
    return Array.from({ length: weeks * 7 }, (_, i) => addDaysStr(start, i));
  }, [cursorMonth]);
  const weekCells = useMemo(() => {
    const start = mondayOf(selectedDay);
    return Array.from({ length: 7 }, (_, i) => addDaysStr(start, i));
  }, [selectedDay]);

  function dayCell(date: string, inMonth: boolean, tall = false) {
    const isSel = date === selectedDay;
    const isToday = date === todayStr();
    const dots = dotsFor(date);
    const count = (entriesByDate.get(date) || []).length;
    const items = itemsFor(date);
    const max = tall ? 6 : 3;
    const shown = items.length > max ? items.slice(0, max - 1) : items;
    const rest = items.slice(shown.length);
    return (
      <button
        key={date}
        type="button"
        onClick={() => tapDay(date)}
        onPointerDown={(e) => pressStart(e, date)}
        onPointerMove={pressMove}
        onPointerUp={pressEnd}
        onPointerCancel={pressEnd}
        onPointerLeave={pressEnd}
        onContextMenu={(e) => {
          if (!isTeam) return;
          e.preventDefault();
          pressEnd();
          openMenu(e.currentTarget, date);
        }}
        aria-label={`${fmtDay(date, locale)}${count ? `, ${nEntries(tr, count)}` : ""}`}
        aria-pressed={isSel}
        className={`cal2-day cal3-cell ${isSel ? "is-sel" : ""} ${menu?.date === date ? "is-held" : ""} flex flex-col items-center justify-start ${tall ? "py-2" : "py-1"} ${inMonth ? "" : "opacity-30"}`}
      >
        <span
          className={`cal3-num grid place-items-center rounded-full tabular-nums transition-colors duration-200 ${tall ? "h-11 w-11 text-[17px]" : "h-10 w-10 text-[16px]"} ${
            isToday ? "cal2-today font-extrabold" : isSel ? "sel-on font-bold" : dayNote(date)?.holiday ? "cal3-holnum font-extrabold" : "font-semibold text-ink"
          }`}
        >
          {Number(date.slice(8, 10))}
        </span>
        <span className="cal3-marks mt-1 flex h-[7px] w-8 items-center justify-center gap-[3px]" aria-hidden>
          {dots.slice(0, 3).map((d, i) =>
            d.kind === "abs" ? (
              <span key={i} className="cal3-ring" />
            ) : d.kind === "insp" ? (
              <span key={i} className="cal3-diamond" />
            ) : (
              <span key={i} className="h-[5px] flex-1 rounded-full" style={{ background: d.color, opacity: d.own ? 1 : 0.4, maxWidth: 10 }} />
            ),
          )}
        </span>
        <span className="cal3-chips" aria-hidden>
          {shown.map((it) => {
            if (it.k === "shift") {
              const place = it.entry.label || it.entry.title;
              return (
                <span
                  key={it.entry.id}
                  className={`cal3-chip ${it.own ? "" : "is-team"}`}
                  style={{ "--c": siteColor(place) } as React.CSSProperties}
                  onPointerEnter={(e) => showHover(e, [it], date)}
                  onPointerLeave={() => setHover(null)}
                >
                  <b className="tabular-nums">{it.entry.startTime}</b>
                  <span className="cal3-t">{place}</span>
                </span>
              );
            }
            if (it.k === "abs")
              return (
                <span key={it.a.id} className="cal3-chip is-abs" onPointerEnter={(e) => showHover(e, [it], date)} onPointerLeave={() => setHover(null)}>
                  <span className="cal3-t">
                    {isTeam ? `${it.a.userName.split(" ")[0]} · ` : ""}
                    {tr(`absence.kind.${it.a.kind}`)}
                  </span>
                </span>
              );
            return (
              <span key={it.i.id} className="cal3-chip is-insp" onPointerEnter={(e) => showHover(e, [it], date)} onPointerLeave={() => setHover(null)}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
                <span className="cal3-t">{it.i.site}</span>
              </span>
            );
          })}
          {rest.length > 0 && (
            <span className="cal3-more" onPointerEnter={(e) => showHover(e, rest, date)} onPointerLeave={() => setHover(null)}>
              {tr("cal.more", { n: rest.length })}
            </span>
          )}
        </span>
      </button>
    );
  }

  /** Überschneidungen eines Tages (15.12.2026): zwei Einsätze derselben Person
      zur gleichen Zeit oder ein Einsatz an einem Abwesenheitstag. Ergebnis:
      Eintrags-ID → kurzer Hinweis. */
  function clashesFor(date: string): Map<string, string> {
    const out = new Map<string, string>();
    const mins = (t: string) => {
      const [h, m] = t.split(":").map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    const rows = entriesByDate.get(date) || [];
    for (let i = 0; i < rows.length; i++) {
      const a = rows[i];
      const aS = mins(a.entry.startTime);
      const aE = a.entry.endTime ? mins(a.entry.endTime) : aS + 60;
      for (let j = 0; j < rows.length; j++) {
        if (i === j) continue;
        const b = rows[j];
        if (b.member.email.toLowerCase() !== a.member.email.toLowerCase()) continue;
        const bS = mins(b.entry.startTime);
        const bE = b.entry.endTime ? mins(b.entry.endTime) : bS + 60;
        if (aS < bE && bS < aE && !out.has(a.entry.id)) {
          out.set(a.entry.id, `Überschneidung ${b.entry.startTime}${b.entry.endTime ? `–${b.entry.endTime}` : ""}`);
        }
      }
      const ab = absences.find((x) => x.userEmail.toLowerCase() === a.member.email.toLowerCase() && date >= x.from && date <= x.to);
      if (ab && !out.has(a.entry.id)) out.set(a.entry.id, `Abwesend: ${tr(`absence.kind.${ab.kind}`)}`);
    }
    return out;
  }

  function dayList(date: string) {
    const clash = clashesFor(date);
    const rows = (entriesByDate.get(date) || []).slice().sort((a, b) => a.entry.startTime.localeCompare(b.entry.startTime));
    const abs = absences.filter((a) => date >= a.from && date <= a.to);
    const insp = inspections.filter((i) => i.at.slice(0, 10) === date);
    return (
        <ol className="mt-3 flex flex-col gap-2">
          {rows.map(({ member, entry, own }) => {
            const place = entry.label || entry.title;
            const row = (
              <>
                <span className="cal2-time tabular-nums">{entry.startTime}{entry.endTime ? `–${entry.endTime}` : ""}</span>
                <span className="cal2-cap" style={{ background: siteColor(place), opacity: own ? 1 : 0.45 }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <h4 className="truncate text-[17px] font-bold tracking-tight">{place}</h4>
                  {(entry.note || (entry.label && entry.title && entry.title !== entry.label)) && (
                    <p className="truncate text-[14px] font-medium text-soft">{entry.note || entry.title}</p>
                  )}
                  {clash.has(entry.id) && <p className="cal2-clash">{clash.get(entry.id)}</p>}
                </span>
                {isTeam && <Avatar name={own ? tr("task.you") : member.name} email={member.email} size={30} />}
              </>
            );
            return (
              <li key={entry.id}>
                {isTeam ? (
                  <button
                    type="button"
                    onClick={() => setSheet({ kind: "move", member, entry })}
                    aria-label={tr("cal.moveAria", { place, name: member.name, time: tr("time.clock", { time: entry.startTime }) })}
                    className={`cal2-row w-full text-left ${own ? "" : "is-quiet"}`}
                  >
                    {row}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent("schifta:shift-detail", { detail: { id: entry.id } }))}
                    className="cal2-row w-full text-left"
                  >
                    {row}
                  </button>
                )}
              </li>
            );
          })}
          {abs.map((a) => (
            <li key={a.id} className="cal2-row">
              <span className="cal2-time">{tr("cal.allDay")}</span>
              <span className="cal2-cap cal3-cap-abs" aria-hidden />
              <span className="min-w-0 flex-1">
                <h4 className="truncate text-[17px] font-bold tracking-tight">
                  {/* Bei einem selbst steht nie der eigene Name. */}
                  {a.userEmail.toLowerCase() === data.me?.toLowerCase() || !isTeam ? (a.kind === "krank" ? tr("absence.meSick") : a.kind === "urlaub" ? tr("absence.meOff") : tr(`absence.kind.${a.kind}`)) : `${a.userName.split(" ")[0]}, ${tr(`absence.kind.${a.kind}`)}`}
                </h4>
                {(() => {
                  // Wo fehlt die Person? Die Objekte, an denen sie an dem Tag eingeplant war.
                  const places = Array.from(new Set(rows.filter((r) => r.member.email.toLowerCase() === a.userEmail.toLowerCase()).map((r) => r.entry.label || r.entry.title).filter(Boolean)));
                  const sub = [places.length ? `fehlt bei ${places.join(", ")}` : "", a.kind === "krank" && a.attachment ? "Krankmeldung liegt vor" : ""].filter(Boolean).join(" · ");
                  return sub ? <p className="truncate text-[14px] font-medium text-soft">{sub}</p> : null;
                })()}
              </span>
            </li>
          ))}
          {insp.map((i) => (
            <li key={i.id} className="cal2-row">
              <span className="cal2-time tabular-nums">
                {new Date(i.at).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false })}
              </span>
              <span className="cal3-cap-insp" aria-hidden>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              <h4 className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-tight">{tr("cal.inspection", { site: i.site })}</h4>
            </li>
          ))}
        </ol>
    );
  }

  if (!loaded) return <WordLoader text={tr("cal.loading")} />;

  const peopleForNew = data.members.filter((m) => m.email !== "me");

  return (
    <section>
      <div className="cal3-top flex items-end justify-between gap-3">
        <h2 className="flex min-w-0 items-baseline gap-2 page-title">
          {/* Kurzer Titel, nie abgeschnitten (14.12.2026): Woche „14.–20. Dez.",
              Tag „Mo., 14. Dez.". */}
          <span className="truncate">{view === "monat" ? monthLabel(cursorMonth, locale).split(" ")[0] : view === "woche" ? weekTitle(selectedDay, locale) : shortDay(selectedDay, locale)}</span>
          {view === "monat" && <span className="hidden text-soft sm:inline">{monthLabel(cursorMonth, locale).split(" ")[1]}</span>}
          <span className={`self-center transition-opacity duration-300 ${busy ? "opacity-100" : "opacity-0"}`} aria-hidden={!busy}>
            <Iris state="thinking" tone="farben" size={18} />
          </span>
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={() => step(-1)} aria-label={tr("cal.prev")} className="cal2-round">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button type="button" onClick={goToday} className="cal2-round w-auto px-4 text-[14.5px] font-bold">
            {tr("common.today")}
          </button>
          <button type="button" onClick={() => step(1)} aria-label={tr("cal.next")} className="cal2-round">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      <SubFilter
        label={tr("cal.viewAria")}
        value={view}
        base="__"
        options={(["tag", "woche", "monat"] as ViewMode[]).map((v) => ({ id: v, label: v === "tag" ? tr("cal.day") : v === "woche" ? tr("cal.week") : tr("cal.month") }))}
        onPick={(id) => setView(id as ViewMode)}
        fallback={
      <div className="cal2-seg mt-5" role="tablist" aria-label={tr("cal.viewAria")}>
        {(["tag", "woche", "monat"] as ViewMode[]).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`flex-1 rounded-full py-2 text-[15px] font-bold transition-colors duration-200 ${view === v ? "cal2-seg-on" : "text-soft"}`}
          >
            {v === "tag" ? tr("cal.day") : v === "woche" ? tr("cal.week") : tr("cal.month")}
          </button>
        ))}
      </div>
        }
      />

      <div
        className="cal2-card mt-3 touch-pan-y overflow-hidden"
        onPointerDown={onSwipeDown}
        onPointerUp={onSwipeUp}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <div className="px-3 pt-2 sm:px-4">
          <div key={`${view}|${view === "monat" ? cursorMonth : view === "tag" ? weekCells[0] : selectedDay}`} className="cal-in" style={{ "--cal-x": `${slideDir * 18}px` } as React.CSSProperties}>
            {view === "monat" && (
              <>
                <div className="cal3-head mt-3 grid grid-cols-7">
                  {weekdays(tr).map((d) => (
                    <p key={d} className="py-1 text-center text-[14px] font-bold text-soft">
                      {d}
                    </p>
                  ))}
                </div>
                <div className="cal3-grid grid grid-cols-7 pb-2">{monthCells.map((date) => dayCell(date, date.slice(0, 7) === cursorMonth))}</div>
              </>
            )}
            {view === "woche" && (
              <div className="cal3-grid cal3-week grid grid-cols-7 pb-2 pt-3">
                {weekCells.map((date, i) => (
                  <div key={date}>
                    <p className="pb-0.5 text-center text-[14px] font-bold text-soft">{weekdays(tr)[i]}</p>
                    {dayCell(date, true, true)}
                  </div>
                ))}
              </div>
            )}
            {/* Tagesansicht: die Woche als Leiste, ein Tipp wechselt den Tag. */}
            {view === "tag" && (
              <div className="cal-days" role="group" aria-label={tr("cal.week")} style={{ "--at": weekCells.indexOf(selectedDay) } as React.CSSProperties}>
                <i aria-hidden />
                {weekCells.map((date, i) => {
                  const n = (entriesByDate.get(date) || []).length;
                  return (
                    <button
                      key={date}
                      type="button"
                      aria-pressed={date === selectedDay}
                      aria-label={`${fmtDay(date, locale)}${n ? `, ${nEntries(tr, n)}` : ""}`}
                      className={`${date === todayStr() ? "is-today" : ""} ${dayNote(date)?.holiday ? "is-hol" : ""}`}
                      onClick={() => pickDay(date)}
                    >
                      <span>{weekdays(tr)[i]}</span>
                      <b>{Number(date.slice(8, 10))}</b>
                      <em aria-hidden>{dotsFor(date).slice(0, 3).map((d, k) => <u key={k} style={{ background: d.kind === "abs" ? "currentColor" : d.color }} />)}</em>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Legende: was die Marken bedeuten. */}
      {isTeam && (
        <p className="cal3-legend" aria-hidden>
          <span><i className="cal3-lg-bar" />{tr("cal.legendShift")}</span>
          <span><i className="cal3-lg-bar is-team" />{tr("cal.legendTeam")}</span>
          <span><i className="cal3-ring" />{tr("cal.legendAbsence")}</span>
          <span><i className="cal3-diamond" />{tr("cal.legendCheck")}</span>
          <span><i className="cal3-hol" />{locale.startsWith("de") ? "Feiertag" : "Holiday"}</span>
        </p>
      )}

      {/* Detail als Zeitachse: in der Wochen-Ansicht alle sieben Tage
          untereinander, sonst der gewählte Tag. */}
      {view === "woche" ? (
        <>
          <h3 className="mt-7 text-[22px] font-extrabold tracking-[-0.02em]">
            {fmtShort(weekCells[0], locale)} – {fmtShort(weekCells[6], locale)}
          </h3>
          {weekCells.every((d) => itemsFor(d).length === 0) ? (
            <div className="mt-3">
              <EmptyState icon="kalender"
                title={tr("cal.weekEmpty")}
                compact
                {...(isTeam ? { actionLabel: tr("cal.assignShift"), onAction: () => setSheet({ kind: "day", date: selectedDay }) } : {})}
              />
            </div>
          ) : (
            weekCells
              .filter((d) => itemsFor(d).length > 0)
              .map((d) => (
                <div key={d} className="mt-4">
                  <p className={`cal3-dayhead ${d === todayStr() ? "is-today" : ""}`}>{fmtDay(d, locale)}</p>
                  {dayList(d)}
                </div>
              ))
          )}
        </>
      ) : (
        <>
          {/* In der Tagesansicht steht das Datum schon groß oben, hier nur noch ein Feiertag. */}
          {(view !== "tag" || dayNote(selectedDay)) && (
          <h3 className="mt-7 text-[22px] font-extrabold tracking-[-0.02em]">
            {view !== "tag" && fmtDay(selectedDay, locale)}
            {dayNote(selectedDay) && <span className={`${view !== "tag" ? "mt-0.5 block text-[17px] font-semibold tracking-normal sm:ml-2 sm:mt-0 sm:inline sm:text-[22px] sm:font-extrabold" : ""} ${dayNote(selectedDay)!.holiday ? "text-primary" : "text-faint"}`}>{dayNote(selectedDay)!.name}</span>}
          </h3>
          )}
          {itemsFor(selectedDay).length === 0 ? (
            <div className="mt-3">
              <EmptyState icon="kalender"
                title={tr("cal.nothingPlanned")}
                compact
                {...(isTeam ? { actionLabel: tr("cal.assignShift"), onAction: () => setSheet({ kind: "day", date: selectedDay }) } : {})}
              />
              {nextUp && (
                <button type="button" className="cal-next" onClick={() => pickDay(nextUp.date)}>
                  <ObjectIcon name={nextUp.label || nextUp.title} size={48} />
                  <span><b>{nextUp.label || nextUp.title}</b>{tr("cal.nextUp", { day: fmtShort(nextUp.date, locale), time: nextUp.startTime })}</span>
                </button>
              )}
            </div>
          ) : (
            dayList(selectedDay)
          )}
        </>
      )}

      {isTeam && (
        <>
          <AiBar
            inputRef={aiInput}
            text={aiText}
            setText={setAiText}
            ai={ai}
            day={selectedDay}
            onAsk={() => void askAi(aiText)}
            onAuto={() => autoPlan(selectedDay, "woche")}
            onAutoDay={() => autoPlan(selectedDay, "tag")}
            onConfirm={(yes) => void confirmAi(yes)}
            onClose={() => setAi(null)}
          />
        </>
      )}

      {hover && (
        <div className="cal3-pop" style={{ left: hover.left, top: hover.top, bottom: hover.bottom }} role="tooltip">
          <p className="cal3-pop-day">{fmtDay(hover.date, locale)}</p>
          {hover.items.map((it) => {
            if (it.k === "shift") {
              const place = it.entry.label || it.entry.title;
              const h = hoursBetween(it.entry.startTime, it.entry.endTime);
              return (
                <div key={it.entry.id} className="cal3-pop-item">
                  <span className="cal3-pop-bar" style={{ background: siteColor(place) }} />
                  <div className="min-w-0 flex-1">
                    <p className="cal3-pop-title">{place}</p>
                    <p className="cal3-pop-line tabular-nums">
                      {it.entry.endTime ? tr("cal.popTime", { from: it.entry.startTime, to: it.entry.endTime }) : tr("cal.popFrom", { time: it.entry.startTime })}
                      {h > 0 && ` · ${tr("cal.popHours", { h: h.toLocaleString(locale, { maximumFractionDigits: 1 }) })}`}
                    </p>
                    {isTeam && <p className="cal3-pop-line">{it.own ? tr("task.you") : it.member.name}</p>}
                    {it.entry.label && it.entry.title && it.entry.title !== it.entry.label && <p className="cal3-pop-line">{it.entry.title}</p>}
                    {it.entry.note && <p className="cal3-pop-note">{it.entry.note}</p>}
                    {it.entry.seriesId && <p className="cal3-pop-line">{tr("cal.popSeries")}</p>}
                  </div>
                </div>
              );
            }
            if (it.k === "abs")
              return (
                <div key={it.a.id} className="cal3-pop-item">
                  <span className="cal3-pop-bar cal3-cap-abs" />
                  <div className="min-w-0 flex-1">
                    <p className="cal3-pop-title">
                      {isTeam ? `${it.a.userName}, ` : ""}
                      {tr(`absence.kind.${it.a.kind}`)}
                    </p>
                    <p className="cal3-pop-line tabular-nums">
                      {it.a.from === it.a.to ? tr("cal.allDay") : `${ddmm(it.a.from)} – ${ddmm(it.a.to)}`}
                    </p>
                  </div>
                </div>
              );
            return (
              <div key={it.i.id} className="cal3-pop-item">
                <span className="cal3-pop-bar bg-ink" />
                <div className="min-w-0 flex-1">
                  <p className="cal3-pop-title">{tr("cal.inspection", { site: it.i.site })}</p>
                  <p className="cal3-pop-line tabular-nums">{tr("time.clock", { time: inspTime(it.i) })}</p>
                  {it.i.byName && <p className="cal3-pop-line">{tr("cal.popBy", { name: it.i.byName })}</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {menu && (
        <DayMenu
          menu={menu}
          count={(entriesByDate.get(menu.date) || []).length}
          onClose={() => setMenu(null)}
          onPick={(what) => {
            const date = menu.date;
            setMenu(null);
            if (what === "new") setSheet({ kind: "day", date });
            if (what === "ai") {
              setAiText(`Am ${ddmm(date)} `);
              window.setTimeout(() => aiInput.current?.focus(), 60);
            }
            if (what === "auto") autoPlan(date, "tag");
            if (what === "week") autoPlan(date, "woche");
          }}
        />
      )}

      {!isTeam && (
        <Sheet open={sheet?.kind === "mine"} onClose={() => setSheet(null)} label={tr("cal.planDay")}>
          {sheet?.kind === "mine" && (
            <MyDay
              date={sheet.date}
              rows={(entriesByDate.get(sheet.date) || []).slice().sort((a, b) => a.entry.startTime.localeCompare(b.entry.startTime))}
              absences={absences.filter((a) => sheet.date >= a.from && sheet.date <= a.to)}
              onDone={() => {
                setSheet(null);
                refresh();
                void fetch("/api/absences", { cache: "no-store" })
                  .then((r) => (r.ok ? r.json() : null))
                  .then((d) => d && setAbsences((d.absences || []).filter((a: Absence) => a.status !== "abgelehnt")))
                  .catch(() => null);
              }}
            />
          )}
        </Sheet>
      )}

      {isTeam && (
        <Sheet open={!!sheet} onClose={() => setSheet(null)} size="lg" /* Vertippt? Der Pfeil führt vom Einsatz zurück in den Tag (Stefan, 30.12.2026, 03:58). */ label={sheet?.kind === "move" ? tr("cal.moveEntry") : tr("cal.planDay")}
          onBack={sheet?.kind === "move" && sheet.from ? () => setSheet({ kind: "day", date: sheet.from as string }) : undefined}>
          {sheet?.kind === "day" && (
            <DayPlan
              date={sheet.date}
              rows={(entriesByDate.get(sheet.date) || []).slice().sort((a, b) => a.entry.startTime.localeCompare(b.entry.startTime))}
              absentNames={absences.filter((a) => sheet.date >= a.from && sheet.date <= a.to).map((a) => a.userEmail.toLowerCase())}
              people={peopleForNew}
              me={data.me}
              onMove={(member, entry) => setSheet({ kind: "move", member, entry, from: sheet.date })}
              onDone={() => {
                setSheet(null);
                refresh();
              }}
            />
          )}
          {sheet?.kind === "move" && (
            <MoveEntry
              member={sheet.member}
              entry={sheet.entry}
              me={data.me}
              onDone={(date) => {
                setSheet(null);
                if (date) pickDay(date);
                refresh();
              }}
            />
          )}
        </Sheet>
      )}
    </section>
  );
}

const field = "h-11 w-full rounded-2xl bg-fill px-4 text-[16px] font-medium outline-none focus:ring-2 focus:ring-primary/40";
const primaryBtn = "inline-flex h-11 w-full items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-paper transition active:scale-[0.98] disabled:opacity-40";

function Note({ tone, children }: { tone: "ok" | "warn" | "err"; children: React.ReactNode }) {
  const cls = tone === "ok" ? "bg-live/10 text-live" : tone === "warn" ? "bg-[#56a1f1] text-[#141414] dark:bg-[#3a3122] dark:text-[#509ef0]" : "bg-danger/10 text-danger";
  return <p className={`rounded-2xl px-4 py-3 text-[15px] font-semibold ${cls}`}>{children}</p>;
}

type MenuAt = { date: string; x: number; y: number; cy: number; size: number; today: boolean };

type AiState = {
  ask: string;
  busy?: boolean;
  reply?: string;
  error?: boolean;
  done?: boolean;
  upgrade?: boolean;
  pendingId?: string;
  pending?: { label: string; warnings?: string[] }[];
};

/**
 * KI-Zeile am Fuß des Admin-Kalenders: ein Satz genügt („Kerstin Mo–Fr
 * 6–10 Büro Müller"), leer bietet sie „Automatisch" für die Woche an.
 * Iris schlägt vor, nichts wird ohne Bestätigung angelegt; wer eingeteilt
 * wird, bekommt danach eine Nachricht.
 */
function AiBar({
  inputRef,
  text,
  setText,
  ai,
  day,
  onAsk,
  onAuto,
  onAutoDay,
  onConfirm,
  onClose,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  text: string;
  setText: (t: string) => void;
  ai: AiState | null;
  day: string;
  onAsk: () => void;
  onAuto: () => void;
  onAutoDay: () => void;
  onConfirm: (yes: boolean) => void;
  onClose: () => void;
}) {
  const { t: tr, locale } = useT();
  const ready = Boolean(text.trim());
  const count = ai?.pending?.length || 0;
  const [tarife, setTarife] = useState(false);
  const [focus, setFocus] = useState(false);
  const [ex, setEx] = useState(0);
  const slot = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  /* Unten fixiert, genau so breit wie die Inhalts-Spalte: Der Platzhalter
     im Fluss gibt links und Breite vor, das Feld schwebt am Bildrand. */
  useLayoutEffect(() => {
    const el = slot.current;
    if (!el) return;
    const place = () => {
      const r = el.getBoundingClientRect();
      dock.current?.style.setProperty("--cai-l", `${r.left}px`);
      dock.current?.style.setProperty("--cai-w", `${r.width}px`);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    ro.observe(document.documentElement);
    window.addEventListener("resize", place);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
    };
  }, []);
  /* Beispiel-Sätze wechseln ruhig durch, solange das Feld leer ist. */
  useEffect(() => {
    if (text || focus) return;
    const id = window.setInterval(() => setEx((n) => (n + 1) % 3), 4200);
    return () => window.clearInterval(id);
  }, [text, focus]);
  const hints = [tr("cal.aiPh"), tr("cal.aiEx1"), tr("cal.aiEx2")];
  return (
    <>
    <div ref={slot} className="cai-slot" aria-hidden />
    <div ref={dock} className="cai-dock">
      {ai && (
        <div className="cai-card cai-rise" role="status" aria-live="polite">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 shrink-0">
              <Iris state={ai.busy ? "thinking" : "idle"} tone="farben" size={24} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold text-soft">{ai.ask}</p>
              {ai.busy && !ai.reply ? (
                <p className="cai-shimmer mt-1 text-[16px] font-semibold">{tr("cal.irisPlans")}</p>
              ) : (
                <p className={`mt-1 whitespace-pre-line text-[16px] font-semibold leading-snug ${ai.error ? "is-plain text-danger" : ""}`}>{ai.reply}</p>
              )}
            </div>
            {!ai.busy && (
              <button type="button" onClick={onClose} aria-label={tr("cal.close")} className="cai-x">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            )}
          </div>
          {ai.upgrade && !ai.busy && (
            <button type="button" onClick={() => setTarife(true)} className={`${primaryBtn} mt-3`}>
              {tr("cal.seePlans")}
            </button>
          )}
          {ai.pending && ai.pendingId && !ai.done && (
            <>
              <ul className="mt-3 flex max-h-[38vh] flex-col gap-1.5 overflow-y-auto">
                {ai.pending.map((p, i) => (
                  <li key={i} className="cai-item" style={{ animationDelay: `${i * 45}ms` }}>
                    <ObjectIcon name={p.label} size={26} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold leading-snug">{p.label}</span>
                      {p.warnings?.map((w) => (
                        <span key={w} className="mt-0.5 block text-[14px] font-medium text-[#141414] dark:text-[#509ef0]">
                          {w}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
              <button type="button" disabled={ai.busy} onClick={() => onConfirm(true)} className={`${primaryBtn} mt-3`}>
                {ai.busy ? tr("cal.assigning") : count === 1 ? tr("cal.assignNotify") : tr("cal.assignNotifyN", { n: count })}
              </button>
              <button type="button" disabled={ai.busy} onClick={() => onConfirm(false)} className="mt-1 h-10 w-full text-[15px] font-semibold text-soft">
                {tr("cal.discard")}
              </button>
            </>
          )}
        </div>
      )}
      {focus && !ready && !ai && (
        <div className="cai-chips cai-rise">
          <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={onAutoDay} className="cai-chip2">
            {tr("cal.chipDay", { date: ddmm(day) })}
          </button>
          <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={onAuto} className="cai-chip2">
            {tr("cal.chipWeek")}
          </button>
        </div>
      )}
      <form
        className="cai-bar"
        onSubmit={(e) => {
          e.preventDefault();
          onAsk();
        }}
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center" aria-hidden>
          <Iris state={ai?.busy ? "thinking" : "idle"} tone="farben" size={26} />
        </span>
        <span className="cai-field">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            enterKeyHint="send"
            aria-label={tr("cal.aiAria")}
            className="w-full bg-transparent text-[16.5px] font-semibold outline-none"
          />
          {!text && (
            <span key={ex} className="cai-hint" aria-hidden>
              {hints[ex]}
            </span>
          )}
        </span>
        {ready ? (
          <button type="submit" aria-label={tr("chat.send")} disabled={ai?.busy} className="cai-send">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          </button>
        ) : (
          <button type="button" onClick={onAuto} disabled={ai?.busy} aria-label={tr("cal.chipWeek")} className="cai-auto">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9L12 2.5zM19 15.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6z" />
            </svg>
            <span className="cai-auto-t">{tr("cal.auto")}</span>
          </button>
        )}
      </form>
      <PreiseSheet open={tarife} onClose={() => setTarife(false)} />
    </div>
    </>
  );
}

/** Kontextmenü nach langem Drücken auf einen Tag — Glas, wie iOS. */
function DayMenu({
  menu,
  count,
  onClose,
  onPick,
}: {
  menu: MenuAt;
  count: number;
  onClose: () => void;
  onPick: (what: "new" | "ai" | "auto" | "week") => void;
}) {
  const { t: tr, locale } = useT();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const w = 264;
  const vw = typeof window !== "undefined" ? window.innerWidth : 400;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const left = Math.min(Math.max(12, menu.x - w / 2), vw - w - 12);
  const below = menu.y + 300 < vh;
  const items: { k: "new" | "ai" | "auto" | "week"; t: string; d: React.ReactNode }[] = [
    { k: "new", t: tr("cal.assignShift"), d: <path d="M12 5v14M5 12h14" /> },
    { k: "ai", t: tr("cal.assignAi"), d: <path d="M4 20l4-1 11-11-3-3L5 16zM14 6l3 3" /> },
    { k: "auto", t: tr("cal.autoDay"), d: <path d="M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2" /> },
    { k: "week", t: tr("cal.autoWeek"), d: <path d="M4 6h16v14H4zM4 10h16M9 3v4M15 3v4" /> },
  ];
  return (
    <div className="cai-scrim" onClick={onClose} onContextMenu={(e) => e.preventDefault()}>
      <span
        aria-hidden
        className={`cai-held ${menu.today ? "is-today" : ""}`}
        style={{ left: menu.x - menu.size / 2, top: menu.cy - menu.size / 2, width: menu.size, height: menu.size }}
      >
        {Number(menu.date.slice(8, 10))}
      </span>
      <div
        role="menu"
        aria-label={fmtDay(menu.date, locale)}
        className="cai-menu"
        style={{ left, width: w, ...(below ? { top: menu.y + 10 } : { bottom: vh - menu.y + 70 }) }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 pb-2 pt-3">
          <p className="text-[17px] font-bold tracking-tight">{fmtDay(menu.date, locale)}</p>
          <p className="text-[14px] font-medium text-soft">{count ? nEntries(tr, count) : tr("cal.stillFree")}</p>
        </div>
        {items.map((it, i) => (
          <button key={it.k} type="button" role="menuitem" onClick={() => onPick(it.k)} className="cai-mi" style={{ animationDelay: `${40 + i * 30}ms` }}>
            <span className="flex-1 text-left">{it.t}</span>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {it.d}
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Eigener Tag (Team-Mitglied): was ansteht, dazu Urlaub eintragen oder krank melden. */
function MyDay({
  date,
  rows,
  absences,
  onDone,
}: {
  date: string;
  rows: { member: Member; entry: CalEntry; own: boolean }[];
  absences: Absence[];
  onDone: () => void;
}) {
  const { t: tr, locale } = useT();
  const [busy, setBusy] = useState<"urlaub" | "krank" | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  async function send(kind: "urlaub" | "krank") {
    if (busy) return;
    setBusy(kind);
    setError("");
    const res = await fetch("/api/absences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, from: date, to: date }),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      const d = res ? await res.json().catch(() => ({})) : {};
      setError(d.error || tr("absence.failed"));
      return;
    }
    setSent(tr("absence.sent"));
    window.setTimeout(onDone, 900);
  }
  return (
    <div className="flex flex-col pb-6 pt-1">
      <h3 className="pr-12 text-[24px] font-extrabold tracking-[-0.02em]">{fmtDay(date, locale)}</h3>
      <p className="mt-0.5 text-[15px] font-medium text-soft">
        {rows.length ? tr("cal.planned", { what: nEntries(tr, rows.length) }) : tr("cal.stillFree")}
      </p>
      {(rows.length > 0 || absences.length > 0) && (
        <ol className="mt-4 flex flex-col gap-1.5">
          {absences.map((a) => (
            <li key={a.id} className="cai-day-row">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-bold">{tr(`absence.kind.${a.kind}`)}</span>
                <span className="block truncate text-[14px] font-medium text-soft">{a.status}</span>
              </span>
            </li>
          ))}
          {rows.map(({ entry }) => (
            <li key={entry.id} className="cai-day-row">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-bold">{entry.label || entry.title}</span>
                <span className="block truncate text-[14px] font-medium text-soft">
                  {tr("time.clock", { time: `${entry.startTime}${entry.endTime ? `–${entry.endTime}` : ""}` })}
                  {entry.note ? `, ${entry.note}` : ""}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-6 grid grid-cols-2 gap-2.5">
        {(["urlaub", "krank"] as const).map((k) => (
          <button
            key={k}
            type="button"
            disabled={!!busy || !!sent}
            onClick={() => void send(k)}
            className="flex min-h-[64px] items-center justify-center rounded-full bg-fill px-4 text-[16px] font-bold text-ink transition active:scale-[0.97] disabled:opacity-50"
          >
            {busy === k ? <WordLoader size={20} inline /> : k === "urlaub" ? "Urlaub eintragen" : "Krank melden"}
          </button>
        ))}
      </div>
      {sent && <p className="mt-3 text-[15px] font-semibold text-live">{sent}</p>}
      {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
    </div>
  );
}

/** Ein Tag im Sheet: was schon steht, darunter direkt einteilen. */
function DayPlan({
  date,
  rows,
  absentNames,
  people,
  me,
  onMove,
  onDone,
}: {
  date: string;
  rows: { member: Member; entry: CalEntry; own: boolean }[];
  absentNames: string[];
  people: Member[];
  me: string | null;
  onMove: (member: Member, entry: CalEntry) => void;
  onDone: () => void;
}) {
  const { t: tr, locale } = useT();
  return (
    <div className="flex flex-col pb-6 pt-1">
      <h3 className="pr-12 text-[22px] font-extrabold tracking-[-0.02em]">{fmtDay(date, locale)}</h3>
      <p className="mt-0.5 text-[15px] font-medium text-soft">
        {rows.length ? tr("cal.planned", { what: nEntries(tr, rows.length) }) : tr("cal.nobody")}
      </p>
      {rows.length > 0 && (
        <ol className="mt-4 flex flex-col gap-1.5">
          {rows.map(({ member, entry, own }) => {
            const place = entry.label || entry.title;
            return (
              <li key={entry.id}>
                <button type="button" onClick={() => onMove(member, entry)} className="cai-day-row w-full text-left">
                  <Avatar name={own ? tr("task.you") : member.name} email={member.email} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-bold">
                      {own ? tr("task.you") : member.name.split(" ")[0]}, {place}
                    </span>
                    <span className="block truncate text-[14px] font-medium text-soft">
                      {tr("time.clock", { time: `${entry.startTime}${entry.endTime ? `–${entry.endTime}` : ""}` })}
                      {entry.note ? `, ${entry.note}` : ""}
                    </span>
                  </span>
                  <svg className="shrink-0 text-faint" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <div className="mt-7">
        <NewEntry date={date} people={people} me={me} absent={absentNames} onDone={onDone} />
      </div>
    </div>
  );
}

const PRESETS: { t: string; s: string; e: string }[] = [
  { t: "cal.early", s: "06:00", e: "10:00" },
  { t: "cal.morning", s: "08:00", e: "12:00" },
  { t: "cal.midday", s: "12:00", e: "16:00" },
  { t: "cal.evening", s: "17:00", e: "21:00" },
];

/**
 * Schicht einteilen — wer, wo, wann, was und Besonderheiten. Vor der
 * Taste steht der ganze Satz, so wie ihn die Person bekommt.
 */
function NewEntry({ date, people, me, absent = [], onDone }: { date: string; people: Member[]; me: string | null; absent?: string[]; onDone: () => void }) {
  const { t: tr, locale } = useT();
  const [sites, setSites] = useState<{ id: string; name: string }[]>([]);
  const [who, setWho] = useState(people.find((p) => p.email.toLowerCase() !== me && !absent.includes(p.email.toLowerCase()))?.email || people[0]?.email || "");
  const [site, setSite] = useState("");
  const [day, setDay] = useState(date);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("12:00");
  const [what, setWhat] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[] | null>(null);

  useEffect(() => {
    // Objekte der Firma (Seitenleiste) und Objekt-Akten — zusammengeführt.
    void Promise.all([
      fetch("/api/company", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/sites", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([c, o]) => {
      const seen = new Set<string>();
      const list: { id: string; name: string }[] = [];
      for (const x of [...((c?.company?.sites || []) as { id: string; name: string }[]), ...((o?.sites || []) as { id: string; name: string }[])]) {
        const k = (x?.name || "").trim().toLowerCase();
        if (!k || seen.has(k)) continue;
        seen.add(k);
        list.push({ id: x.id || k, name: x.name.trim() });
      }
      setSites(list);
      // Nur ein Objekt: das ist es. Bei mehreren wählt die Leitung selbst (M32, 30.12.2026).
      setSite((s) => s || (list.length === 1 ? list[0].name : ""));
    });
  }, []);

  const person = people.find((p) => p.email === who);
  const others = person && person.email.toLowerCase() !== me;
  const first = person ? (person.email.toLowerCase() === me ? tr("task.you") : person.name.split(" ")[0]) : "";
  const isAbsent = person ? absent.includes(person.email.toLowerCase()) : false;

  // Automatische Zeiteinteilung (15.12.2026): hat die Person an dem Tag schon
  // Einsätze, beginnt der neue direkt nach dem letzten; Überschneidungen
  // melden sich sofort, mit Vorschlag zum Übernehmen.
  const toMin = (t: string) => {
    const [h, m] = (t || "0:0").split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const fromMin = (n: number) => `${String(Math.min(23, Math.floor(n / 60))).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  const dayEntries = (person?.entries || []).filter((e) => e.date === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const lastEnd = dayEntries.reduce((m, e) => Math.max(m, e.endTime ? toMin(e.endTime) : toMin(e.startTime) + 60), 0);
  const touched = useRef(false);
  useEffect(() => {
    if (touched.current || dayEntries.length === 0) return;
    const s0 = Math.min(lastEnd, 21 * 60);
    setStart(fromMin(s0));
    setEnd(fromMin(Math.min(s0 + 240, 23 * 60 + 30)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who, day]);
  const clashNow = end && start < end ? dayEntries.find((e) => toMin(start) < (e.endTime ? toMin(e.endTime) : toMin(e.startTime) + 60) && toMin(e.startTime) < toMin(end)) : undefined;

  async function save() {
    // Ein Einsatz gehört immer zu einem Objekt. Die Taste bleibt antippbar und sagt, was fehlt.
    if (sites.length > 0 && !site.trim()) return setError(tr("cal.whichSite"));
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "schedule",
        forEmail: who,
        title: what.trim() || site,
        label: site,
        note: note.trim() || undefined,
        startTime: start,
        endTime: end || undefined,
        dates: [day],
      }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) return setError(d.error || tr("wages.failed"));
    if (typeof navigator !== "undefined") navigator.vibrate?.(8);
    if (d.warnings?.length) setWarnings(d.warnings);
    else onDone();
  }

  if (warnings) {
    return (
      <div className="flex flex-col gap-3">
        <Note tone="ok">{others ? tr("cal.assignedSent", { name: first }) : tr("cal.assigned")}</Note>
        {warnings.map((w) => (
          <Note key={w} tone="warn">
            {w}
          </Note>
        ))}
        <button className={primaryBtn} onClick={onDone}>
          Fertig
        </button>
      </div>
    );
  }

  if (people.length === 0) return <Note tone="warn">{tr("cal.inviteFirst")}</Note>;

  return (
    <div className="flex flex-col gap-5">
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label={tr("cal.who")}>
        {people.map((p) => {
          const on = p.email === who;
          const off = absent.includes(p.email.toLowerCase());
          return (
            <button
              key={p.email}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setWho(p.email)}
              className={`cai-person ${on ? "is-on" : ""} ${off ? "is-off" : ""}`}
            >
              <Avatar name={p.email.toLowerCase() === me ? tr("task.you") : p.name} email={p.email} size={44} />
              <span className="mt-1.5 max-w-[68px] truncate text-[14px] font-semibold">{p.email.toLowerCase() === me ? tr("task.you") : p.name.split(" ")[0]}</span>
              {off && <span className="text-[14px] font-semibold text-soft">{tr("cal.off")}</span>}
            </button>
          );
        })}
      </div>

      {sites.length > 0 ? (
        <div className="-mx-1 flex flex-wrap gap-1.5 px-1" role="radiogroup" aria-label={tr("cal.where")}>
          {sites.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={site === s.name} onClick={() => { setSite(s.name); setError(""); }} className={`cai-chip ${site === s.name ? "is-on" : ""}`}>
              <ObjectIcon name={s.name} size={20} />
              {s.name}
            </button>
          ))}
        </div>
      ) : (
        <LabelPicker value={site} onChange={setSite} sites={[]} />
      )}

      <div className="flex flex-col gap-2">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1">
          {PRESETS.map((p) => (
            <button
              key={p.t}
              type="button"
              onClick={() => {
                touched.current = true;
                setStart(p.s);
                setEnd(p.e);
              }}
              className={`cai-chip ${start === p.s && end === p.e ? "is-on" : ""}`}
            >
              {tr(p.t)}
              <span className="tabular-nums text-soft">
                {Number(p.s.slice(0, 2))}–{Number(p.e.slice(0, 2))}
              </span>
            </button>
          ))}
        </div>
        <DateInput className={field}  value={day} onChange={(e) => setDay(e.target.value)} aria-label={tr("te.day")} />
        <div className="flex gap-2">
          <TimeInput className={field}  value={start} onChange={(e) => { touched.current = true; setStart(e.target.value); }} aria-label={tr("wages.start")} />
          <TimeInput className={field}  value={end} onChange={(e) => { touched.current = true; setEnd(e.target.value); }} aria-label={tr("cal.end")} />
        </div>
        {clashNow && (
          <div className="rounded-2xl bg-[#fbe9e3] px-4 py-3 text-[14.5px] font-semibold text-[#9a2f17] dark:bg-[#3a2621] dark:text-[#4798ee]" role="alert">
            Überschneidung: {first || "Die Person"} ist {clashNow.startTime}{clashNow.endTime ? `–${clashNow.endTime}` : ""} bei {clashNow.label || clashNow.title}.
            <button
              type="button"
              className="mt-1 block font-bold underline underline-offset-2"
              onClick={() => {
                touched.current = true;
                const s0 = Math.min(lastEnd, 21 * 60);
                setStart(fromMin(s0));
                setEnd(fromMin(Math.min(s0 + (toMin(end) - toMin(start) > 0 ? toMin(end) - toMin(start) : 240), 23 * 60 + 30)));
              }}
            >
              Ab {fromMin(Math.min(lastEnd, 21 * 60))} Uhr einplanen
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <input className={field} value={what} onChange={(e) => setWhat(e.target.value)} placeholder={tr("cal.whatPh")} aria-label={tr("cal.what")} maxLength={120} />
        <textarea
          className={`${field} h-auto min-h-[88px] resize-none py-3 leading-snug`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={tr("cal.notePh")}
          aria-label={tr("cal.notes")}
          maxLength={500}
          rows={3}
        />
      </div>

      {site.trim() && who && (
        <div className="cai-sum">
          <p className="text-[16px] font-semibold leading-snug">
            {first}, {fmtShort(day, locale)}, {tr("time.clock", { time: `${start}${end ? `–${end}` : ""}` })}, {site}
            {what.trim() ? `: ${what.trim()}` : ""}
          </p>
          <p className="mt-1 text-[14px] font-medium text-soft">
            {isAbsent
              ? tr("cal.absentThatDay", { name: first })
              : others
                ? tr(note.trim() ? "cal.getsDetailsNotes" : "cal.getsDetails", { name: first })
                : tr("cal.yourCalendar")}
          </p>
        </div>
      )}

      {error && <Note tone="err">{error}</Note>}
      <button className={primaryBtn} disabled={busy || (!site.trim() && sites.length === 0) || !who || !day || !start} onClick={() => void save()}>
        {busy ? tr("cal.assigning") : others ? tr("cal.assignSend", { name: first }) : tr("cal.assign")}
      </button>
    </div>
  );
}

/**
 * Einsatz verschieben — zweistufig: erst prüft der Server (Konflikte,
 * Hinweise, wer benachrichtigt wird), dann bestätigt der Admin.
 */
function MoveEntry({ member, entry, me, onDone }: { member: Member; entry: CalEntry; me: string | null; onDone: (date?: string) => void }) {
  const { t: tr, locale } = useT();
  const [day, setDay] = useState(entry.date);
  const [start, setStart] = useState(entry.startTime);
  const [end, setEnd] = useState(entry.endTime || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [check, setCheck] = useState<{ warnings: string[]; notifies: string | null } | null>(null);
  const changed = day !== entry.date || start !== entry.startTime || end !== (entry.endTime || "");

  async function call(dryRun: boolean) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/calendar", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: member.email, id: entry.id, date: day, startTime: start, endTime: end || undefined, dryRun }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) {
      setCheck(null);
      return setError(d.error || tr("wages.failed"));
    }
    if (dryRun) setCheck({ warnings: d.warnings || [], notifies: d.notifies || null });
    else onDone(day);
  }

  return (
    <div className="flex flex-col gap-3 pb-6 pt-1">
      <div className="flex items-center gap-3 pr-12">
        <ObjectIcon name={entry.label || entry.title} size={44} />
        <div className="min-w-0">
          <p className="truncate text-[17px] font-bold">{entry.label || entry.title}</p>
          <p className="truncate text-[15px] font-medium">{member.email.toLowerCase() === me ? tr("cal.yourEntry") : member.name}</p>
        </div>
      </div>
      <DateInput
        className={field}
        
        value={day}
        onChange={(e) => {
          setDay(e.target.value);
          setCheck(null);
        }}
        aria-label={tr("te.day")}
      />
      <div className="flex gap-2">
        <TimeInput
          className={field}
          
          value={start}
          onChange={(e) => {
            setStart(e.target.value);
            setCheck(null);
          }}
          aria-label={tr("wages.start")}
        />
        <TimeInput
          className={field}
          
          value={end}
          onChange={(e) => {
            setEnd(e.target.value);
            setCheck(null);
          }}
          aria-label={tr("cal.end")}
        />
      </div>
      {error && <Note tone="err">{error}</Note>}
      {check && (
        <>
          {check.warnings.map((w) => (
            <Note key={w} tone="warn">
              {w}
            </Note>
          ))}
          <p className="px-1 text-[15px] font-medium">
            {check.notifies ? tr("cal.willBeNotified", { name: check.notifies.split(" ")[0] }) : tr("cal.noConsequences")}
          </p>
        </>
      )}
      <button className={primaryBtn} disabled={busy || !changed || !day || !start} onClick={() => void call(!check)}>
        {busy ? tr("cal.moment") : check ? tr("cal.confirmMove") : tr("cal.move")}
      </button>
    </div>
  );
}
