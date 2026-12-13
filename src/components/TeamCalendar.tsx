"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ABSENCE_LABELS, type Absence } from "@/lib/types";
import { siteColor } from "./LightMap";
import { EmptyState } from "./UiStates";

import { IrisLoader } from "./IrisMoments";
type CalEntry = {
  id: string;
  date: string;
  startTime: string;
  endTime?: string;
  title: string;
  label?: string;
  seriesId?: string;
};
type Member = { name: string; email: string; entries: CalEntry[] };
type Inspection = { id: string; site: string; byName: string; at: string };
type ViewMode = "tag" | "woche" | "monat";

function fmtDay(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}
function addDaysStr(dateStr: string, n: number) {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function todayStr() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
}
function monthLabel(ym: string) {
  return new Date(`${ym}-01T12:00:00`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
}
function shiftMonth(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
/** Montag der Woche, in der `dateStr` liegt. */
function mondayOf(dateStr: string) {
  const d = new Date(`${dateStr}T12:00:00`);
  const dow = (d.getDay() + 6) % 7;
  return addDaysStr(dateStr, -dow);
}

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/**
 * Kalender nach der Referenz (Stefan, 11.12.2026, 23:03 Uhr):
 * Monats-Raster auf heller Karte, darunter im selben Karten-Fuss ein
 * DUNKLES BAND mit dem Ansicht-Umschalter Tag/Woche/Monat. Der
 * gewählte Tag ist ein GEFÜLLTER Kreis, unter Tagen mit Einträgen
 * stehen farbige Punkte. Darunter die Einträge des Tages als Karten
 * mit farbigen DATUMS-BLÖCKEN. Farben/Typo in Schiftas Welt
 * (Primär-Blau/Violett statt Orange/Rot der Vorlage). Ersetzt die
 * frühere Bibliotheks-Darstellung (EventCalendar) vollständig.
 */
export default function TeamCalendar({ mode }: { mode: "team" | "personal" }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [selectedDay, setSelectedDay] = useState<string>(todayStr());
  const [cursorMonth, setCursorMonth] = useState<string>(todayStr().slice(0, 7));
  const [view, setView] = useState<ViewMode>("monat");
  const [loaded, setLoaded] = useState(false);
  // Wisch-Navigation (Stefan, 23:45 Uhr): Links/rechts wischen
  // wechselt Monat/Woche/Tag — mit weichem Übergang in Wisch-Richtung.
  const [slideDir, setSlideDir] = useState(0);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);

  const load = useCallback(async () => {
    if (mode === "team") {
      // Fenster = Cursor-Monat ± 7 Tage (max. 45 Tage). Die API deckelt
      // den Zeitraum bei 62 Tagen — das frühere ±70-Tage-Fenster
      // (141 Tage) lief deshalb IMMER in ein 400, `members` blieb leer
      // und der Team-Kalender zeigte nie Einträge (Defekt, gefunden
      // 12.12.2026). Monatswechsel lädt neu (cursorMonth-Abhängigkeit);
      // die ±7 Tage decken die Rand-Wochen des Monatsrasters ab.
      const first = `${cursorMonth}-01`;
      const from = addDaysStr(first, -7);
      const to = addDaysStr(`${shiftMonth(cursorMonth, 1)}-01`, 6);
      const res = await fetch(`/api/admin/calendar?from=${from}&to=${to}`, { cache: "no-store" }).catch(() => null);
      if (res?.ok) {
        const data = await res.json();
        setMembers(data.members || []);
      }
      const insp = await fetch("/api/inspections", { cache: "no-store" }).catch(() => null);
      if (insp?.ok) {
        const d = await insp.json();
        setInspections(d.inspections || []);
      }
    } else {
      const res = await fetch("/api/schedule", { cache: "no-store" }).catch(() => null);
      if (res?.ok) {
        const data = await res.json();
        setMembers([{ name: "Du", email: "me", entries: data.entries || [] }]);
      }
    }
    const abs = await fetch("/api/absences", { cache: "no-store" }).catch(() => null);
    if (abs?.ok) {
      const d = await abs.json();
      setAbsences((d.absences || []).filter((a: Absence) => a.status !== "abgelehnt"));
    }
    setLoaded(true);
  }, [mode, cursorMonth]);

  useEffect(() => {
    void load();
  }, [load]);

  // Einträge je Datum (für Punkte + Tagesliste), Abwesenheiten, Kontrollen.
  const entriesByDate = useMemo(() => {
    const map = new Map<string, { member: Member; entry: CalEntry }[]>();
    for (const m of members) {
      for (const e of m.entries) {
        const list = map.get(e.date) || [];
        list.push({ member: m, entry: e });
        map.set(e.date, list);
      }
    }
    return map;
  }, [members]);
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

  const dayEntries = (entriesByDate.get(selectedDay) || [])
    .slice()
    .sort((a, b) => a.entry.startTime.localeCompare(b.entry.startTime));
  const dayAbsences = absences.filter((a) => selectedDay >= a.from && selectedDay <= a.to);
  const dayInspections = inspections.filter((i) => i.at.slice(0, 10) === selectedDay);

  function dotsFor(date: string): string[] {
    const colors: string[] = [];
    for (const { entry } of entriesByDate.get(date) || []) {
      const c = siteColor(entry.label || entry.title);
      if (!colors.includes(c)) colors.push(c);
      if (colors.length >= 3) break;
    }
    if (colors.length < 3 && absenceDays.has(date)) colors.push("#7763b4");
    return colors;
  }

  function pickDay(date: string) {
    setSelectedDay(date);
    setCursorMonth(date.slice(0, 7));
  }

  /** Ein Schritt vor/zurück — für Pfeile UND Wisch-Geste dieselbe Logik. */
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

  // Zellen des Monats-Rasters (Montag zuerst, inkl. Randtage).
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
    const dayNum = Number(date.slice(8, 10));
    return (
      <button
        key={date}
        type="button"
        onClick={() => pickDay(date)}
        aria-label={fmtDay(date)}
        aria-pressed={isSel}
        className={`flex flex-col items-center justify-start ${tall ? "py-2.5" : "py-1.5"} rounded-2xl transition active:scale-95 ${
          inMonth ? "" : "opacity-35"
        }`}
      >
        <span
          className={`grid place-items-center rounded-full font-bold tabular-nums ${
            tall ? "h-11 w-11 text-[16px]" : "h-9 w-9 text-[14.5px]"
          } ${
            isSel
              ? "bg-primary text-white shadow-pop"
              : isToday
                ? "text-primary ring-2 ring-primary/50"
                : "text-ink"
          }`}
        >
          {dayNum}
        </span>
        <span className="mt-1 flex h-[5px] items-center gap-[3px]" aria-hidden>
          {dots.map((c, i) => (
            <span key={i} className="h-[5px] w-[5px] rounded-full" style={{ background: c }} />
          ))}
        </span>
      </button>
    );
  }

  const selDate = new Date(`${selectedDay}T12:00:00`);
  const selWeekday = selDate.toLocaleDateString("de-DE", { weekday: "short" }).replace(".", "");
  const selDayNum = Number(selectedDay.slice(8, 10));

  if (!loaded) return <IrisLoader text="Kalender lädt …" />;

  return (
    <section>
      <h2 className="text-headline font-bold tracking-tight">{mode === "team" ? "Team-Kalender" : "Mein Kalender"}</h2>

      {/* Karte: Raster oben, dunkles Band mit Umschalter unten.
          Wisch-Gesten auf der ganzen Karte (Stefan, 23:45 Uhr). */}
      <div
        className="mt-5 touch-pan-y overflow-hidden rounded-card bg-white card-soft"
        onPointerDown={onSwipeDown}
        onPointerUp={onSwipeUp}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <div className="px-4 pt-4 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[17px] font-bold tracking-tight">
              {view === "monat" ? monthLabel(cursorMonth) : fmtDay(selectedDay)}
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Vorheriger Zeitraum"
                className="grid h-9 w-9 place-items-center rounded-full bg-fill text-soft transition hover:text-ink active:scale-95"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => pickDay(todayStr())}
                className="rounded-full bg-fill px-3.5 py-2 text-[13px] font-bold text-soft transition hover:text-ink active:scale-95"
              >
                Heute
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Weiter"
                className="grid h-9 w-9 place-items-center rounded-full bg-fill text-soft transition hover:text-ink active:scale-95"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>

          {/* Wechsel-Übergang: Der Raster-Bereich gleitet weich in
              Wisch-/Pfeil-Richtung ein (Key erzwingt den Neustart). */}
          <div
            key={`${view}|${view === "monat" ? cursorMonth : selectedDay}`}
            className="cal-in"
            style={{ "--cal-x": `${slideDir * 16}px` } as React.CSSProperties}
          >
          {view === "monat" && (
            <>
              <div className="mt-3 grid grid-cols-7">
                {WEEKDAYS.map((d) => (
                  <p key={d} className="py-1 text-center text-[12px] font-bold uppercase tracking-[0.02em] text-faint">
                    {d}
                  </p>
                ))}
              </div>
              <div className="grid grid-cols-7 pb-2">
                {monthCells.map((date) => dayCell(date, date.slice(0, 7) === cursorMonth))}
              </div>
            </>
          )}
          {view === "woche" && (
            <div className="grid grid-cols-7 pb-2 pt-3">
              {weekCells.map((date, i) => (
                <div key={date}>
                  <p className="pb-0.5 text-center text-[12px] font-bold uppercase tracking-[0.02em] text-faint">{WEEKDAYS[i]}</p>
                  {dayCell(date, true, true)}
                </div>
              ))}
            </div>
          )}
          {view === "tag" && (
            <div className="flex items-center gap-4 pb-4 pt-3">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary text-white shadow-pop">
                <span className="text-center leading-none">
                  <span className="block text-[10.5px] font-bold uppercase tracking-[0.02em]">{selWeekday}</span>
                  <span className="mt-0.5 block text-[20px] font-bold tabular-nums">{selDayNum}</span>
                </span>
              </span>
              <p className="text-[16px] font-bold leading-snug tracking-tight">{fmtDay(selectedDay)}</p>
            </div>
          )}
          </div>
        </div>

        {/* Dunkles Band: Ansicht-Umschalter Tag / Woche / Monat. */}
        <div className="cal-band px-4 py-3">
          <div className="flex rounded-full bg-white/10 p-1" role="tablist" aria-label="Kalender-Ansicht">
            {(
              [
                { id: "tag" as ViewMode, label: "Tag" },
                { id: "woche" as ViewMode, label: "Woche" },
                { id: "monat" as ViewMode, label: "Monat" },
              ]
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={view === v.id}
                onClick={() => setView(v.id)}
                className={`flex-1 rounded-full py-2 text-[13.5px] font-bold transition active:scale-[0.98] ${
                  view === v.id ? "cal-tab-on bg-white text-ink shadow" : "text-white/65 hover:text-white"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Einträge des Tages: Karten mit farbigen Datums-Blöcken. */}
      <h3 className="mt-7 text-section font-bold tracking-tight">{fmtDay(selectedDay)}</h3>
      {dayEntries.length === 0 && dayAbsences.length === 0 && dayInspections.length === 0 ? (
        <div className="mt-3">
          <EmptyState title="An dem Tag ist nichts geplant." sub="Neue Einsätze entstehen über Pläne, Bedarf oder die Auto-Einteilung." compact />
        </div>
      ) : (
        <ul className="mt-3 flex flex-col gap-2.5">
          {dayEntries.map(({ member, entry }) => {
            const color = siteColor(entry.label || entry.title);
            return (
              <li key={entry.id} className="flex items-center gap-3.5 rounded-card bg-white p-3.5 card-soft">
                <span
                  className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl text-white"
                  style={{ background: color }}
                  aria-hidden
                >
                  <span className="text-center leading-none">
                    <span className="block text-[10px] font-bold uppercase tracking-[0.02em] opacity-85">{selWeekday}</span>
                    <span className="mt-0.5 block text-[19px] font-bold tabular-nums">{selDayNum}</span>
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15.5px] font-bold tracking-tight">{entry.label || entry.title}</span>
                  <span className="mt-0.5 block truncate text-[13px] font-medium text-soft">
                    {mode === "team" ? `${member.name} · ` : ""}
                    {entry.startTime}
                    {entry.endTime ? `–${entry.endTime}` : ""} Uhr
                    {entry.seriesId ? " · Serie" : ""}
                  </span>
                </span>
              </li>
            );
          })}
          {dayAbsences.map((a) => (
            <li key={a.id} className="flex items-center gap-3.5 rounded-card bg-white p-3.5 card-soft">
              <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl bg-secondary text-white" aria-hidden>
                <span className="text-center leading-none">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.02em] opacity-85">{selWeekday}</span>
                  <span className="mt-0.5 block text-[19px] font-bold tabular-nums">{selDayNum}</span>
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15.5px] font-bold tracking-tight">
                  Abwesenheit: {ABSENCE_LABELS[a.kind]}
                </span>
                <span className="mt-0.5 block truncate text-[13px] font-medium text-soft">
                  {mode === "team" ? `${a.userName} · ` : ""}({a.status})
                </span>
              </span>
            </li>
          ))}
          {dayInspections.map((i) => (
            <li key={i.id} className="flex items-center gap-3.5 rounded-card bg-white p-3.5 card-soft">
              <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl bg-ink text-white" aria-hidden>
                <span className="text-center leading-none">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.02em] opacity-85">{selWeekday}</span>
                  <span className="mt-0.5 block text-[19px] font-bold tabular-nums">{selDayNum}</span>
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15.5px] font-bold tracking-tight">Kontrolle: {i.site}</span>
                <span className="mt-0.5 block truncate text-[13px] font-medium text-soft">von {i.byName}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
