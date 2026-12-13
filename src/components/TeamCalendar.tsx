"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ABSENCE_LABELS, type Absence } from "@/lib/types";
import Iris from "./Iris";
import { IrisLoader } from "./IrisMoments";
import { siteColor } from "./LightMap";
import ObjectIcon from "./ObjectIcon";
import Avatar from "./Avatar";
import Sheet from "./Sheet";
import { EmptyState } from "./UiStates";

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
type Window = { members: Member[]; me: string | null };

function fmtDay(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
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

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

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
  const isTeam = mode === "team";
  const [data, setData] = useState<Window>({ members: [], me: null });
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [selectedDay, setSelectedDay] = useState<string>(todayStr());
  const [cursorMonth, setCursorMonth] = useState<string>(todayStr().slice(0, 7));
  const [view, setView] = useState<ViewMode>("monat");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [slideDir, setSlideDir] = useState(0);
  const [sheet, setSheet] = useState<null | { kind: "new" } | { kind: "move"; member: Member; entry: CalEntry }>(null);
  const cache = useRef(new Map<string, Window>());
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);

  const fetchWindow = useCallback(
    async (ym: string): Promise<Window | null> => {
      if (!isTeam) {
        const res = await fetch("/api/schedule", { cache: "no-store" }).catch(() => null);
        if (!res?.ok) return null;
        const d = await res.json();
        return { members: [{ name: "Du", email: "me", entries: d.entries || [] }], me: "me" };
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

  const dayEntries = (entriesByDate.get(selectedDay) || []).slice().sort((a, b) => a.entry.startTime.localeCompare(b.entry.startTime));
  const dayAbsences = absences.filter((a) => selectedDay >= a.from && selectedDay <= a.to);
  const dayInspections = inspections.filter((i) => i.at.slice(0, 10) === selectedDay);

  /** Punkte der Monatszelle: eigene voll, Team ruhig; Abwesenheit violett. */
  function dotsFor(date: string): { color: string; own: boolean }[] {
    const out: { color: string; own: boolean }[] = [];
    const list = (entriesByDate.get(date) || []).slice().sort((a, b) => Number(b.own) - Number(a.own));
    for (const { entry, own } of list) {
      const c = siteColor(entry.label || entry.title);
      if (!out.some((d) => d.color === c)) out.push({ color: c, own });
      if (out.length >= 3) break;
    }
    if (out.length < 3 && absenceDays.has(date)) out.push({ color: "#7763b4", own: true });
    return out;
  }

  function pickDay(date: string) {
    setSelectedDay(date);
    setCursorMonth(date.slice(0, 7));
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
    return (
      <button
        key={date}
        type="button"
        onClick={() => pickDay(date)}
        aria-label={`${fmtDay(date)}${count ? `, ${count} ${count === 1 ? "Einsatz" : "Einsätze"}` : ""}`}
        aria-pressed={isSel}
        className={`cal2-day flex flex-col items-center justify-start ${tall ? "py-2" : "py-1"} ${inMonth ? "" : "opacity-30"}`}
      >
        <span
          className={`grid place-items-center rounded-full tabular-nums transition-colors duration-200 ${tall ? "h-11 w-11 text-[17px]" : "h-10 w-10 text-[16px]"} ${
            isToday ? "cal2-today font-extrabold" : isSel ? "sel-on font-bold" : "font-semibold text-ink"
          }`}
        >
          {Number(date.slice(8, 10))}
        </span>
        <span className="mt-1 flex h-[5px] w-7 items-center justify-center gap-[2px]" aria-hidden>
          {dots.slice(0, 3).map((d, i) => (
            <span key={i} className="h-[5px] flex-1 rounded-full" style={{ background: d.color, opacity: d.own ? 1 : 0.4, maxWidth: 9 }} />
          ))}
        </span>
      </button>
    );
  }

  if (!loaded) return <IrisLoader text="Kalender lädt …" />;

  const peopleForNew = data.members.filter((m) => m.email !== "me");

  return (
    <section>
      <div className="flex items-end justify-between gap-3">
        <h2 className="flex min-w-0 items-baseline gap-2 text-[28px] font-extrabold sm:text-[30px] leading-none tracking-[-0.03em]">
          <span className="truncate">{view === "monat" ? monthLabel(cursorMonth).split(" ")[0] : fmtDay(selectedDay)}</span>
          {view === "monat" && <span className="hidden text-soft sm:inline">{monthLabel(cursorMonth).split(" ")[1]}</span>}
          <span className={`self-center transition-opacity duration-300 ${busy ? "opacity-100" : "opacity-0"}`} aria-hidden={!busy}>
            <Iris state="thinking" tone="farben" size={18} />
          </span>
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={() => step(-1)} aria-label="Vorheriger Zeitraum" className="cal2-round">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button type="button" onClick={goToday} className="cal2-round w-auto px-4 text-[14.5px] font-bold">
            Heute
          </button>
          <button type="button" onClick={() => step(1)} aria-label="Weiter" className="cal2-round">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      <div className="cal2-seg mt-5" role="tablist" aria-label="Kalender-Ansicht">
        {(["tag", "woche", "monat"] as ViewMode[]).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`flex-1 rounded-full py-2 text-[15px] font-bold transition-colors duration-200 ${view === v ? "cal2-seg-on" : "text-soft"}`}
          >
            {v === "tag" ? "Tag" : v === "woche" ? "Woche" : "Monat"}
          </button>
        ))}
      </div>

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
          <div key={`${view}|${view === "monat" ? cursorMonth : selectedDay}`} className="cal-in" style={{ "--cal-x": `${slideDir * 18}px` } as React.CSSProperties}>
            {view === "monat" && (
              <>
                <div className="mt-3 grid grid-cols-7">
                  {WEEKDAYS.map((d) => (
                    <p key={d} className="py-1 text-center text-[14px] font-bold text-soft">
                      {d}
                    </p>
                  ))}
                </div>
                <div className="grid grid-cols-7 pb-2">{monthCells.map((date) => dayCell(date, date.slice(0, 7) === cursorMonth))}</div>
              </>
            )}
            {view === "woche" && (
              <div className="grid grid-cols-7 pb-2 pt-3">
                {weekCells.map((date, i) => (
                  <div key={date}>
                    <p className="pb-0.5 text-center text-[14px] font-bold text-soft">{WEEKDAYS[i]}</p>
                    {dayCell(date, true, true)}
                  </div>
                ))}
              </div>
            )}
            {view === "tag" && <div className="pb-3" />}
          </div>
        </div>

      </div>

      {/* Tages-Detail als Zeitachse: Zeit links, Objekt-Icon, wer wo ist. */}
      <h3 className="mt-8 text-[22px] font-extrabold tracking-[-0.02em]">{fmtDay(selectedDay)}</h3>
      {dayEntries.length === 0 && dayAbsences.length === 0 && dayInspections.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            title="An dem Tag ist nichts geplant."
            compact
            {...(isTeam ? { actionLabel: "Einsatz anlegen", onAction: () => setSheet({ kind: "new" }) } : {})}
          />
        </div>
      ) : (
        <ol className="mt-3 flex flex-col gap-2">
          {dayEntries.map(({ member, entry, own }) => {
            const place = entry.label || entry.title;
            const row = (
              <>
                <span className="cal2-time tabular-nums">{entry.startTime}{entry.endTime ? `–${entry.endTime}` : ""}</span>
                <span className="cal2-cap" style={{ background: siteColor(place), opacity: own ? 1 : 0.45 }} aria-hidden />
                <h4 className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-tight">{place}</h4>
                {isTeam && <Avatar name={own ? "Du" : member.name} email={member.email} size={30} />}
              </>
            );
            return (
              <li key={entry.id}>
                {isTeam ? (
                  <button
                    type="button"
                    onClick={() => setSheet({ kind: "move", member, entry })}
                    aria-label={`${place}, ${member.name}, ${entry.startTime} Uhr — verschieben`}
                    className={`cal2-row w-full text-left ${own ? "" : "is-quiet"}`}
                  >
                    {row}
                  </button>
                ) : (
                  <div className="cal2-row">{row}</div>
                )}
              </li>
            );
          })}
          {dayAbsences.map((a) => (
            <li key={a.id} className="cal2-row">
              <span className="cal2-time">ganztags</span>
              <span className="cal2-cap bg-[#7763b4]" aria-hidden />
              <h4 className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-tight">
                {isTeam ? `${a.userName.split(" ")[0]}, ` : ""}
                {ABSENCE_LABELS[a.kind]}
              </h4>
            </li>
          ))}
          {dayInspections.map((i) => (
            <li key={i.id} className="cal2-row">
              <span className="cal2-time tabular-nums">
                {new Date(i.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
              </span>
              <span className="cal2-cap bg-ink" aria-hidden />
              <h4 className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-tight">Kontrolle: {i.site}</h4>
            </li>
          ))}
        </ol>
      )}

      {isTeam && (
        <Sheet open={!!sheet} onClose={() => setSheet(null)} label={sheet?.kind === "move" ? "Einsatz verschieben" : "Einsatz anlegen"}>
          {sheet?.kind === "new" && (
            <NewEntry
              date={selectedDay}
              people={peopleForNew}
              me={data.me}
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
  const cls = tone === "ok" ? "bg-live/10 text-live" : tone === "warn" ? "bg-[#f3e7c9] text-[#6b4f10] dark:bg-[#3a3122] dark:text-[#f0d79b]" : "bg-danger/10 text-danger";
  return <p className={`rounded-2xl px-4 py-3 text-[15px] font-semibold ${cls}`}>{children}</p>;
}

/** Einsatz anlegen — Ziel-Person wird benachrichtigt, das steht vor der Taste. */
function NewEntry({ date, people, me, onDone }: { date: string; people: Member[]; me: string | null; onDone: () => void }) {
  const [sites, setSites] = useState<{ id: string; name: string }[]>([]);
  const [who, setWho] = useState(people.find((p) => p.email.toLowerCase() !== me)?.email || people[0]?.email || "");
  const [site, setSite] = useState("");
  const [day, setDay] = useState(date);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("12:00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[] | null>(null);

  useEffect(() => {
    void fetch("/api/sites", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { sites: [] }))
      .then((d) => {
        const list = (d.sites || []) as { id: string; name: string }[];
        setSites(list);
        setSite((s) => s || list[0]?.name || "");
      })
      .catch(() => undefined);
  }, []);

  const person = people.find((p) => p.email === who);
  const others = person && person.email.toLowerCase() !== me;

  async function save() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "schedule", forEmail: who, title: site, label: site, startTime: start, endTime: end || undefined, dates: [day] }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) return setError(d.error || "Das hat nicht geklappt.");
    if (d.warnings?.length) setWarnings(d.warnings);
    else onDone();
  }

  if (warnings) {
    return (
      <div className="flex flex-col gap-3 pb-6 pt-1">
        <Note tone="ok">Eingeplant{others ? `, ${person?.name.split(" ")[0]} ist benachrichtigt` : ""}.</Note>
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

  return (
    <div className="flex flex-col gap-3 pb-6 pt-1">
      <h3 className="pr-12 text-[20px] font-bold tracking-tight">Neuer Einsatz</h3>
      {people.length === 0 ? (
        <Note tone="warn">Lade zuerst jemanden ins Team ein.</Note>
      ) : (
        <>
          <select className={field} value={who} onChange={(e) => setWho(e.target.value)} aria-label="Person">
            {people.map((p) => (
              <option key={p.email} value={p.email}>
                {p.email.toLowerCase() === me ? `${p.name} (du)` : p.name}
              </option>
            ))}
          </select>
          {sites.length > 0 ? (
            <select className={field} value={site} onChange={(e) => setSite(e.target.value)} aria-label="Objekt">
              {sites.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : (
            <input className={field} value={site} onChange={(e) => setSite(e.target.value)} placeholder="Objekt oder Einsatz" aria-label="Objekt" />
          )}
          <input className={field} type="date" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Tag" />
          <div className="flex gap-2">
            <input className={field} type="time" value={start} onChange={(e) => setStart(e.target.value)} aria-label="Beginn" />
            <input className={field} type="time" value={end} onChange={(e) => setEnd(e.target.value)} aria-label="Ende" />
          </div>
          {others && <p className="px-1 text-[15px] font-medium">{person?.name.split(" ")[0]} bekommt eine Benachrichtigung.</p>}
          {error && <Note tone="err">{error}</Note>}
          <button className={primaryBtn} disabled={busy || !site.trim() || !who || !day || !start} onClick={() => void save()}>
            {busy ? "Plane ein …" : "Einplanen"}
          </button>
        </>
      )}
    </div>
  );
}

/**
 * Einsatz verschieben — zweistufig: erst prüft der Server (Konflikte,
 * Hinweise, wer benachrichtigt wird), dann bestätigt der Admin.
 */
function MoveEntry({ member, entry, me, onDone }: { member: Member; entry: CalEntry; me: string | null; onDone: (date?: string) => void }) {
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
      return setError(d.error || "Das hat nicht geklappt.");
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
          <p className="truncate text-[15px] font-medium">{member.email.toLowerCase() === me ? "Dein Einsatz" : member.name}</p>
        </div>
      </div>
      <input
        className={field}
        type="date"
        value={day}
        onChange={(e) => {
          setDay(e.target.value);
          setCheck(null);
        }}
        aria-label="Tag"
      />
      <div className="flex gap-2">
        <input
          className={field}
          type="time"
          value={start}
          onChange={(e) => {
            setStart(e.target.value);
            setCheck(null);
          }}
          aria-label="Beginn"
        />
        <input
          className={field}
          type="time"
          value={end}
          onChange={(e) => {
            setEnd(e.target.value);
            setCheck(null);
          }}
          aria-label="Ende"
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
            {check.notifies ? `${check.notifies.split(" ")[0]} wird über die Änderung benachrichtigt.` : "Keine weiteren Folgen."}
          </p>
        </>
      )}
      <button className={primaryBtn} disabled={busy || !changed || !day || !start} onClick={() => void call(!check)}>
        {busy ? "Einen Moment …" : check ? "Verschieben bestätigen" : "Verschieben"}
      </button>
    </div>
  );
}
