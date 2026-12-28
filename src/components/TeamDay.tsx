"use client";

/**
 * Der Tag des Teams als Zeitleiste (Stefan, 28.12.2026: „moderner, wie würde es Notion machen"), nur am breiten Rechner.
 * Jede Person steht genau einmal: Gesicht, wo sie ist, ihre Einsätze auf der Uhr und rechts die Arbeitszeit. Geplantes ist
 * hell, Gearbeitetes kräftiger, was läuft im Hellblau und wächst bis zur Jetzt-Linie. Ersetzt dort „Team heute" und „Team".
 */
import { useCallback, useEffect, useState } from "react";
import type { DayRow } from "@/lib/timesheet";
import { useT } from "@/lib/i18n/client";
import Avatar from "./Avatar";
import Sheet from "./Sheet";
import ShiftEvents from "./ShiftEvents";
import { PersonDetail, type TeamPerson } from "./TeamLive";

type Entry = { id: string; startTime: string; endTime?: string; title: string; label?: string };
type Bar = { key: string; from: number; to: number; name: string; time: string; kind: "plan" | "done" | "live"; open: { id: string; email: string } | DayRow };

const LIMIT = 8;
const dayKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
const clock = (iso: string | number) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const DAY = 24 * 60;

export default function TeamDay({ people }: { people: TeamPerson[] }) {
  const { t, locale } = useT();
  const [plan, setPlan] = useState<Record<string, Entry[]>>({});
  const [rows, setRows] = useState<DayRow[]>([]);
  const [state, setState] = useState<"load" | "ok" | "fail">("load");
  const [now, setNow] = useState(() => Date.now());
  const [all, setAll] = useState(false);
  const [person, setPerson] = useState<TeamPerson | null>(null);
  const [shift, setShift] = useState<DayRow | null>(null);

  const load = useCallback(async () => {
    const day = dayKey();
    const get = (url: string) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [cal, sheet] = await Promise.all([get(`/api/admin/calendar?from=${day}&to=${day}`), get(`/api/timesheet?day=${day}`)]);
    setNow(Date.now());
    // Scheitert das Laden, bleibt der letzte Stand stehen; ohne Stand wird es gesagt.
    if (!cal || !sheet) return setState((s) => (s === "ok" ? s : "fail"));
    setPlan(Object.fromEntries((cal.members as { email: string; entries: Entry[] }[]).map((m) => [m.email.toLowerCase(), m.entries])));
    setRows(sheet.rows || []);
    setState("ok");
  }, []);
  // Neu, wenn sich der Live-Stand der Personen ändert (der kommt ohnehin jede Minute), kein eigener Takt.
  const stamp = people.map((p) => `${p.email}${p.live ? 1 : 0}${p.paused ? 1 : 0}${p.nextStart || ""}`).join();
  useEffect(() => { void load(); }, [load, stamp]);
  useEffect(() => {
    const on = () => void load();
    window.addEventListener("schifta:live-tick", on);
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => { window.removeEventListener("schifta:live-tick", on); window.clearInterval(tick); };
  }, [load]);

  const nowMin = mins(clock(now));
  const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);

  const list = people.map((p) => {
    const mail = p.email.toLowerCase();
    // Versehentlich gestartete Schichten unter einer Minute stören nur (wie in DayWages).
    const worked = rows.filter((r) => r.email.toLowerCase() === mail && (r.minutes > 0 || r.status !== "done"));
    const bars: Bar[] = (plan[mail] || []).map((e) => {
      const from = mins(e.startTime);
      const end = e.endTime ? mins(e.endTime) : from + 60;
      return { key: e.id, from, to: end > from ? end : DAY, name: e.label || e.title, time: e.endTime ? `${e.startTime} – ${e.endTime}` : e.startTime, kind: "plan", open: { id: e.id, email: p.email } };
    });
    for (const r of worked) {
      const from = mins(clock(r.startAt));
      const live = r.status !== "done";
      const end = live ? nowMin : r.endAt ? mins(clock(r.endAt)) : from;
      bars.push({ key: r.id, from, to: end >= from ? end : DAY, name: r.label || t("dw.noSite"), time: `${clock(r.startAt)} – ${live || !r.endAt ? t("dw.now") : clock(r.endAt)}`, kind: live ? "live" : "done", open: r });
    }
    return { p, bars, minutes: worked.reduce((a, r) => a + r.minutes + (r.goodwill?.minutes || 0), 0), first: Math.min(DAY, ...bars.map((b) => b.from)) };
  });
  list.sort((a, b) => Number(Boolean(b.p.live)) - Number(Boolean(a.p.live)) || a.first - b.first || a.p.name.localeCompare(b.p.name));

  // Ausschnitt der Uhr: alles, was heute vorkommt, mindestens acht Stunden.
  const edges = list.flatMap((x) => x.bars.flatMap((b) => [b.from, b.to])).concat(nowMin);
  let h0 = Math.floor(Math.min(...edges) / 60);
  let h1 = Math.min(24, Math.ceil((Math.max(...edges) + 1) / 60));
  while (h1 - h0 < 8) { if (h1 < 24) h1++; if (h1 - h0 < 8 && h0 > 0) h0--; }
  const span = (h1 - h0) * 60;
  const at = (m: number) => ((m - h0 * 60) / span) * 100;
  const step = h1 - h0 > 12 ? 3 : 2;
  const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i).filter((h) => (h - h0) % step === 0);

  const live = people.filter((p) => p.live).length;
  const cost = rows.reduce((a, r) => a + (r.wage || 0), 0);
  const total = list.reduce((a, x) => a + x.minutes, 0);
  const place = (p: TeamPerson, bars: Bar[]) => (p.live ? (p.paused ? t("shift.pause") : p.site || t("day.running")) : p.nextStart ? p.site || t("td.from", { time: p.nextStart }) : bars.length ? t("td.done") : state === "ok" ? t("td.free") : "");
  const shown = all ? list : list.slice(0, LIMIT);

  return (
    <section className="td" aria-label={t("dw.title")}>
      <header className="td-head">
        <h2>{t("dw.title")}</h2>
        {/* Vor dem Laden wird nichts behauptet. */}
        {(live > 0 || state === "ok") && <span className={live ? "td-live is-on" : "td-live"}>{live > 0 && <i aria-hidden />}{live ? t("td.live", { n: live, total: people.length }) : t("td.nobody")}</span>}
      </header>

      {state === "fail" ? (
        <div className="td-fail"><p>{t("td.fail")}</p><button type="button" onClick={() => { setState("load"); void load(); }}>{t("td.again")}</button></div>
      ) : (
        <div className={state === "load" ? "td-grid is-load" : "td-grid"}>
          <div className="td-axis" aria-hidden>
            <span />
            <div>
              {hours.map((h) => { const x = at(h * 60); return Math.abs(x - at(nowMin)) > 10 && <span key={h} style={{ left: `${x}%` }}>{String(h).padStart(2, "0")}</span>; })}
              <b style={{ left: `${at(nowMin)}%` }}>{clock(now)}</b>
            </div>
            <span />
          </div>
          <ul>
            {shown.map(({ p, bars, minutes }) => (
              <li key={p.email}>
                <button type="button" className="td-who" onClick={() => setPerson(p)}>
                  <span className={p.live ? "td-face is-live" : "td-face"}><Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={36} noMenu /></span>
                  <span><b>{p.name}</b><span>{place(p, bars)}</span></span>
                </button>
                <div className="td-track">
                  <i className="td-now" style={{ left: `${at(nowMin)}%` }} aria-hidden />
                  {bars.map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      className={`td-bar is-${b.kind}`}
                      style={{ left: `${at(b.from)}%`, width: `${Math.max(1.4, at(b.to) - at(b.from))}%` }}
                      title={`${b.name}, ${b.time}`}
                      aria-label={`${p.name}: ${b.name}, ${b.time}`}
                      onClick={() => ("startAt" in b.open ? setShift(b.open) : window.dispatchEvent(new CustomEvent("schifta:shift-detail", { detail: b.open })))}
                    >
                      <span>{b.name}</span>
                      <span aria-hidden>{b.time.slice(0, 5)}</span>
                    </button>
                  ))}
                </div>
                <span className="td-sum">{minutes > 0 ? dur(minutes) : ""}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {list.length > LIMIT && <button type="button" className="td-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? t("tasks.less") : `${t("tasks.more")} (${list.length - LIMIT})`}</button>}

      {total > 0 && (
        <footer className="td-foot">
          <p><span>{t("td.worked")}</span><b>{dur(total)}</b></p>
          {cost > 0 && <p><span>{t("dw.cost")}</span><b>{cost.toLocaleString(locale, { style: "currency", currency: "EUR" })}</b></p>}
        </footer>
      )}
      <Sheet open={person !== null} onClose={() => setPerson(null)} label={person?.name || ""}>
        {person && <PersonDetail p={person} isAdmin />}
      </Sheet>
      {/* Gearbeitete Schicht: derselbe Verlauf wie in „Team heute" am Handy. */}
      <Sheet open={shift !== null} onClose={() => setShift(null)} label={shift?.name || ""}>
        {shift && (
          <div className="td-schicht">
            <h2>{shift.name}, <span>{shift.label || t("dw.noSite")}</span></h2>
            <p><b>{dur(shift.minutes + (shift.goodwill?.minutes || 0))}</b>{shift.wage !== undefined && <b>{shift.wage.toLocaleString(locale, { style: "currency", currency: "EUR" })}</b>}</p>
            <ShiftEvents id={shift.id} email={shift.email} label={shift.label} />
          </div>
        )}
      </Sheet>
    </section>
  );
}
