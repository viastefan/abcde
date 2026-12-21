"use client";

/**
 * Stundenzettel am großen Bildschirm (Stefan, 15.12.2026): oben die Woche in
 * einer großen Zahl, darunter für die Leitung die Tabelle Team mal Tage, für die
 * eigene Zeit ein Wochenbild mit echten Uhrzeiten in den Farben der Objekte.
 * Rechts steht immer, was man angetippt hat, mit Verlauf und Aufrunden.
 * Am Handy bleibt die bisherige Ansicht (`phone`).
 */
import SubFilter from "./SubFilter";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import { useSiteColors } from "@/lib/site-look";
import type { DayRow } from "@/lib/timesheet";
import Avatar from "./Avatar";
import DayWages from "./DayWages";
import Nachtrag from "./Nachtrag";
import PdfTiles from "./PdfTiles";
import TimesheetFilter from "./TimesheetFilter";

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hours = (iso: string) => { const d = new Date(iso); return d.getHours() + d.getMinutes() / 60; };
const paid = (r: DayRow) => r.minutes + (r.goodwill?.minutes || 0);
const short = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

function Big({ minutes }: { minutes: number }) {
  return <>{minutes >= 60 && <>{Math.floor(minutes / 60)}<i>h</i></>}{minutes >= 60 ? String(minutes % 60).padStart(2, "0") : minutes}<i>min</i></>;
}

export default function Timesheet({ lead, phone, records }: { lead: boolean; phone: ReactNode; records: ReactNode }) {
  const { t } = useT();
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const q = window.matchMedia("(min-width: 1000px)");
    const on = () => setWide(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  if (wide === null) return null;
  return (
    <div className="flex flex-col gap-10">
      {wide ? <Board lead={lead} /> : phone}
      <TimesheetFilter lead={lead} />
      <PdfTiles only={["times", "plan", "history", "all"]} />
      {wide ? <details className="tsb-edit"><summary>{t("tsb.edit")}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg></summary>{records}</details> : records}
    </div>
  );
}

function Board({ lead }: { lead: boolean }) {
  const { t, locale } = useT();
  const color = useSiteColors();
  const [view, setView] = useState<"team" | "mine">(lead ? "team" : "mine");
  const [week, setWeek] = useState(0);
  const [rows, setRows] = useState<DayRow[] | null>(null);
  const [pick, setPick] = useState<{ day: string; email?: string }>({ day: key(new Date()) });
  const [report, setReport] = useState<"" | "busy" | "done" | "fail">("");
  const today = key(new Date());
  const days = useMemo(() => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + week * 7);
    return Array.from({ length: 7 }, (_, i) => key(new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, 12)));
  }, [week]);
  const eur = (n: number) => n.toLocaleString(locale, { style: "currency", currency: "EUR" });
  const load = useCallback(async () => {
    const r = await fetch(`/api/timesheet?from=${days[0]}&to=${days[6]}${view === "mine" ? "&mine=1" : ""}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setRows(((await r.json()).rows as DayRow[]).filter((x) => x.minutes > 0 || x.status !== "done"));
  }, [days, view]);
  useEffect(() => {
    void load();
    const names = ["schifta:live-tick", "schifta:shifts-changed", "schifta:goodwill"];
    const on = () => void load();
    names.forEach((n) => window.addEventListener(n, on));
    return () => names.forEach((n) => window.removeEventListener(n, on));
  }, [load]);
  // Andere Woche: der heutige Tag, sonst der erste mit Zeiten.
  useEffect(() => setPick({ day: days.includes(today) ? today : days[0] }), [days, today]);

  const list = rows || [];
  const total = list.reduce((a, r) => a + paid(r), 0);
  const pause = list.reduce((a, r) => a + r.breakMinutes, 0);
  const wage = list.reduce((a, r) => a + (r.wage || 0), 0);
  const open = list.filter((r) => r.status === "done" && !r.locked).length;
  const day = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, o);
  const people = [...new Map(list.map((r) => [r.email, r])).values()].sort((a, b) => a.name.localeCompare(b.name));

  const lo = Math.max(0, Math.min(6, ...list.map((r) => Math.floor(hours(r.startAt)))));
  const hi = Math.min(24, Math.max(18, ...list.map((r) => Math.ceil(hours(r.endAt || new Date().toISOString())) || 24)));
  const at = (h: number) => `${((Math.max(lo, Math.min(hi, h)) - lo) / (hi - lo)) * 100}%`;

  return (
    <div className="tsb">
      <header className="tsb-top">
        <h2 className="page-title">{t("pdf.times")}</h2>
        {lead && (
          <SubFilter
            label={t("pdf.times")}
            value={view}
            base="__"
            options={(["team", "mine"] as const).map((v) => ({ id: v, label: t(`tsb.${v}`) }))}
            onPick={(id) => { setRows(null); setView(id as "team" | "mine"); setPick({ day: pick.day }); }}
            fallback={
              <div className="tsb-seg" role="tablist">
            {(["team", "mine"] as const).map((v) => <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => { setRows(null); setView(v); setPick({ day: pick.day }); }}>{t(`tsb.${v}`)}</button>)}
          </div>
            }
          />
        )}
        <div className="tsb-nav">
          <button type="button" onClick={() => setWeek(week - 1)} aria-label={t("tsb.prev")}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg></button>
          <button type="button" className="is-now" onClick={() => setWeek(0)}>{day(days[0], { day: "numeric", month: "short" })} – {day(days[6], { day: "numeric", month: "short" })}</button>
          <button type="button" onClick={() => setWeek(week + 1)} disabled={week >= 0} aria-label={t("tsb.next")}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg></button>
        </div>
      </header>

      <div className="tsb-sum" key={`${days[0]}${view}`}>
        <p className="tsb-big"><b><Big minutes={total} /></b>{t("tsb.worked")}</p>
        <dl>
          {wage > 0 && <div><dt>{t("tsb.wage")}</dt><dd>{eur(wage)}</dd></div>}
          <div><dt>{t("tsb.shifts")}</dt><dd>{list.length}</dd></div>
          <div><dt>{t("tsb.break")}</dt><dd>{short(pause)} h</dd></div>
          {view === "team" && open > 0 && <div><dt>{t("tsb.open")}</dt><dd>{open}</dd></div>}
        </dl>
      </div>

      <div className="tsb-body">
        <section className="tsb-card">
          {rows && view === "team" && (people.length ? (
            <table className="tsb-tab">
              <thead>
                <tr>
                  <th aria-label={t("tsb.team")} />
                  {days.map((d) => <th key={d} className={`${d === today ? "is-today" : ""} ${pick.day === d && !pick.email ? "is-on" : ""}`}><button type="button" onClick={() => setPick({ day: d })}>{day(d, { weekday: "short" }).replace(".", "")}<b>{Number(d.slice(8))}</b></button></th>)}
                  <th className="is-sum">{t("tsb.sum")}</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => {
                  const own = list.filter((r) => r.email === p.email);
                  return (
                    <tr key={p.email}>
                      <th scope="row"><span><Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={40} /><b>{p.name.split(" ")[0]}</b></span></th>
                      {days.map((d) => {
                        const cell = own.filter((r) => r.day === d);
                        const m = cell.reduce((a, r) => a + paid(r), 0);
                        return (
                          <td key={d}>
                            {cell.length > 0 ? (
                              <button type="button" className={`${pick.day === d && pick.email === p.email ? "is-on" : ""} ${cell.some((r) => r.status !== "done") ? "is-live" : ""}`} onClick={() => setPick({ day: d, email: p.email })} aria-label={`${p.name}, ${day(d, { weekday: "long" })}, ${short(m)} h`}>
                                {short(m)}
                                <span aria-hidden>{cell.map((r) => <i key={r.id} style={{ background: color(r.label), flexGrow: Math.max(1, r.minutes) }} />)}</span>
                              </button>
                            ) : <em aria-hidden />}
                          </td>
                        );
                      })}
                      <td className="is-sum"><b>{short(own.reduce((a, r) => a + paid(r), 0))}</b>{own.some((r) => r.wage) && <small>{eur(own.reduce((a, r) => a + (r.wage || 0), 0))}</small>}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr><th />{days.map((d) => { const m = list.filter((r) => r.day === d).reduce((a, r) => a + paid(r), 0); return <td key={d}>{m ? short(m) : ""}</td>; })}<td className="is-sum"><b>{short(total)}</b></td></tr>
              </tfoot>
            </table>
          ) : <p className="tsb-none">{t("tsb.none")}</p>)}

          {rows && view === "mine" && (
            <div className="tsb-week">
              <div className="tsb-hours" aria-hidden>{Array.from({ length: Math.floor((hi - lo) / 2) + 1 }, (_, i) => lo + i * 2).map((h) => <span key={h} style={{ top: at(h) }}>{h}</span>)}</div>
              {days.map((d) => {
                const cell = list.filter((r) => r.day === d);
                const m = cell.reduce((a, r) => a + paid(r), 0);
                return (
                  <button key={d} type="button" className={`tsb-day ${d === today ? "is-today" : ""} ${pick.day === d ? "is-on" : ""}`} onClick={() => setPick({ day: d })} aria-pressed={pick.day === d}>
                    <span className="tsb-dh">{day(d, { weekday: "short" }).replace(".", "")}<b>{Number(d.slice(8))}</b></span>
                    <span className="tsb-col">
                      {Array.from({ length: Math.floor((hi - lo) / 2) + 1 }, (_, i) => lo + i * 2).map((h) => <u key={h} style={{ top: at(h) }} />)}
                      {cell.map((r, i) => {
                        const a = hours(r.startAt);
                        const b = r.endAt ? (hours(r.endAt) <= a ? 24 : hours(r.endAt)) : hours(new Date().toISOString());
                        return (
                          <span key={r.id} className={`tsb-block ${r.status !== "done" ? "is-live" : ""}`} style={{ top: at(a), height: `max(14px, ${((Math.min(hi, b) - a) / (hi - lo)) * 100}%)`, ["--c" as string]: color(r.label), ["--i" as string]: i + days.indexOf(d) }}>
                            {(r.breaks || []).filter(([, e]) => e).map(([s, e]) => <s key={s} style={{ top: `${((hours(s) - a) / Math.max(0.01, b - a)) * 100}%`, height: `${((hours(e!) - hours(s)) / Math.max(0.01, b - a)) * 100}%` }} />)}
                            {b - a > 1 && <span>{r.label}</span>}
                          </span>
                        );
                      })}
                    </span>
                    <span className="tsb-df">{m ? short(m) : t("tsb.free")}</span>
                  </button>
                );
              })}
            </div>
          )}
          {!rows && <div className="tsb-wait" />}
        </section>

        <aside className="tsb-side">
          <DayWages key={`${pick.day}${pick.email || ""}${view}`} side day={pick.day} only={pick.email} mine={view === "mine"} />
          <Nachtrag />
          {week === 0 && (
            <button type="button" className="tsb-send" disabled={report === "busy" || report === "done"} onClick={async () => { setReport("busy"); const r = await fetch("/api/reports/weekly", { method: "POST" }).catch(() => null); setReport(r?.ok ? "done" : "fail"); }}>
              {report === "done" ? t("tsb.reportDone") : t("tsb.report")}
            </button>
          )}
          {report === "fail" && <p className="sd-err" role="alert">{t("tsb.reportFail")}</p>}
        </aside>
      </div>
    </div>
  );
}
