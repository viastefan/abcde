"use client";

import { useEffect, useMemo, useState } from "react";
import { coordsText, osmPointUrl, siteMatchFor } from "@/lib/geo";
import {
  breakMsTotal,
  CONDITION_LABELS,
  formatDuration,
  netMs,
  rangeTimes,
  isOverlong,
  type JobSite,
  type Shift,
} from "@/lib/types";
import { StoryTimeline } from "./SessionStory";
import { ErrorNote } from "./UiStates";
import Nachtrag from "./Nachtrag";
import ObjectIcon from "./ObjectIcon";

/** Montag 00:00 der Woche, in der `d` liegt. */
function mondayOf(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  const dow = (out.getDay() + 6) % 7; // Montag = 0
  out.setDate(out.getDate() - dow);
  return out;
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

/** Start-Standort im Stundenzettel (Bündel 11): Objekt + Adresse +
    Entfernung, wenn das Objekt zugeordnet ist — sonst Koordinaten. */
function stampText(s: Shift, geo: NonNullable<Shift["startGeo"]>, sites: JobSite[]): string {
  const m = siteMatchFor(sites, s.label, geo);
  if (m) return `${m.site.name}${m.site.address ? `, ${m.site.address}` : ""} · ${m.distanceM} m`;
  return coordsText(geo);
}

export default function WeekView({ shifts }: { shifts: Shift[] }) {
  const [offset, setOffset] = useState(0); // Wochen relativ zu heute
  const [reportState, setReportState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [openShift, setOpenShift] = useState<string | null>(null);
  /* Objekte der Firma für die Standort-Zeilen (Bündel 11). */
  const [sites, setSites] = useState<JobSite[]>([]);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
      if (alive && res?.ok) setSites((await res.json()).company?.sites || []);
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function sendWeeklyReport() {
    setReportState("sending");
    const res = await fetch("/api/reports/weekly", { method: "POST" }).catch(() => null);
    setReportState(res?.ok ? "sent" : "failed");
  }

  const { days, totalMs, totalBreakMs, rangeLabel } = useMemo(() => {
    const start = mondayOf(new Date());
    start.setDate(start.getDate() + offset * 7);
    const days: { date: Date; ms: number; breakMs: number; count: number; dayShifts: Shift[] }[] = [];
    let total = 0;
    let totalBreak = 0;
    for (let i = 0; i < 7; i++) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      // Je Kalendertag geschnitten (13.12.2026): Schichten über
      // Mitternacht zählen anteilig, Überlappungen nur einmal.
      const from = new Date(date);
      from.setHours(0, 0, 0, 0);
      const to = new Date(from);
      to.setDate(from.getDate() + 1);
      const dayShifts = shifts
        .filter((s) => {
          const st = new Date(s.startAt).getTime();
          const en = s.endAt ? new Date(s.endAt).getTime() : Date.now();
          return st < to.getTime() && en > from.getTime();
        })
        .sort((a, b) => a.startAt.localeCompare(b.startAt));
      const { net: ms, pause: breakMs } = rangeTimes(dayShifts, from.getTime(), to.getTime());
      days.push({ date, ms, breakMs, count: dayShifts.length, dayShifts });
      total += ms;
      totalBreak += breakMs;
    }
    const end = days[6].date;
    const fmt = (d: Date) => d.toLocaleDateString("de-DE", { day: "numeric", month: "short" });
    return { days, totalMs: total, totalBreakMs: totalBreak, rangeLabel: `${fmt(start)} – ${fmt(end)}` };
  }, [shifts, offset]);

  const maxMs = Math.max(...days.map((d) => d.ms), 1);
  const today = new Date();

  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="page-title">Stundenzettel</h2>
        <div className="flex items-center gap-1">
          <button
            onClick={() => { setOpenDay(null); setOffset((o) => o - 1); }}
            aria-label="Vorige Woche"
            className="grid h-10 w-10 place-items-center rounded-full bg-fill transition hover:bg-line active:scale-95"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <button
            onClick={() => setOffset(0)}
            disabled={offset === 0}
            className="flex h-10 items-center rounded-full bg-fill px-3.5 text-sm font-medium transition hover:bg-line disabled:opacity-40"
          >
            Heute
          </button>
          <button
            onClick={() => { setOpenDay(null); setOffset((o) => o + 1); }}
            aria-label="Nächste Woche"
            className="grid h-10 w-10 place-items-center rounded-full bg-fill transition hover:bg-line active:scale-95"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      </div>
      <p className="mt-1.5 text-[17px] font-semibold tracking-tight text-soft">{rangeLabel}</p>

      {/* Die Woche auf einen Blick: Summe links, sieben Säulen rechts. Ein Tipp
          auf eine Säule zeigt nur diesen Tag (Stefan, 15.12.2026). */}
      <div className="ws-hero">
        <div className="ws-sum">
          <p className="ws-big"><BigDuration ms={totalMs} /></p>
          <p>Arbeitszeit</p>
          <p className="ws-pause"><b>{formatDuration(totalBreakMs)}</b> Pause</p>
        </div>
        <ul className="ws-bars">
          {days.map(({ date, ms, count }) => {
            const key = date.toISOString();
            return (
              <li key={key}>
                <button
                  type="button"
                  disabled={count === 0}
                  aria-pressed={openDay === key}
                  onClick={() => setOpenDay(openDay === key ? null : key)}
                  aria-label={`${date.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}${count ? `, ${formatDuration(ms)}` : ", frei"}`}
                  className={`${sameDay(date, today) ? "is-today" : ""} ${openDay && openDay !== key ? "is-dim" : ""}`}
                >
                  <em>{count ? formatDuration(ms).replace(/ min$/, "").replace(" h ", ":").replace(/:(\d)$/, ":0$1") : ""}</em>
                  <span><i style={{ height: count ? `${Math.max(7, Math.round((ms / maxMs) * 100))}%` : "5px" }} /></span>
                  <b>{date.toLocaleDateString("de-DE", { weekday: "short" }).replace(".", "")}</b>
                  <small>{date.getDate()}</small>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <Nachtrag className="mt-6" />

      <div className="ws-days">
        {days.filter((d) => d.dayShifts.length > 0 && (!openDay || openDay === d.date.toISOString())).reverse().map(({ date, ms, breakMs, dayShifts }) => (
          <section key={date.toISOString()}>
            <header>
              <h3>{sameDay(date, today) ? "Heute" : date.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</h3>
              <p>{breakMs >= 60000 ? `${formatDuration(breakMs)} Pause` : ""}<b>{formatDuration(ms)}</b></p>
            </header>
            <ul>
              {dayShifts.map((s) => {
                const isOpen = openShift === s.id;
                return (
                  <li key={s.id}>
                    <button type="button" className="ws-row" aria-expanded={isOpen} onClick={() => setOpenShift(isOpen ? null : s.id)}>
                      <ObjectIcon name={s.label || "Schicht"} size={48} mark />
                      <span className="min-w-0 flex-1">
                        <b>{s.label || "Schicht"}</b>
                        <span>
                          {timeLabel(s.startAt)} bis {s.endAt ? timeLabel(s.endAt) : "jetzt"}
                          {s.lateEntry ? ", Nachtrag" : s.offline ? ", offline" : ""}
                          {isOverlong(s) ? ", läuft seit über 14 h" : ""}
                        </span>
                      </span>
                      {s.status !== "done" ? <em className="is-live">{s.status === "paused" ? "Pause" : "Läuft"}</em> : s.approval?.status === "freigegeben" ? <em>Freigegeben</em> : s.approval?.status === "zurueck" ? <em className="is-live">Zurück</em> : null}
                      <strong>{formatDuration(netMs(s))}</strong>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={isOpen ? "is-open" : ""}><path d="M9 5l7 7-7 7" /></svg>
                    </button>
                    {isOpen && (
                    <div className="ws-more">
                      {/* Start-Standorte der Schicht (Bündel 11): je
                          Start eine Zeile — Objekt/Adresse oder
                          Koordinaten, dazu der Karten-Link. */}
                      {s.startGeo && (
                        <p className="mt-0.5 text-[15px] text-faint">
                          Start · {stampText(s, s.startGeo, sites)}{" "}
                          <a
                            href={osmPointUrl(s.startGeo.lat, s.startGeo.lng)}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-soft underline decoration-line underline-offset-2 transition hover:text-ink"
                          >
                            Karte
                          </a>
                        </p>
                      )}
                      {s.endGeo && (
                        <p className="mt-0.5 text-[15px] text-faint">
                          Stopp · {stampText(s, s.endGeo, sites)}{" "}
                          <a
                            href={osmPointUrl(s.endGeo.lat, s.endGeo.lng)}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-soft underline decoration-line underline-offset-2 transition hover:text-ink"
                          >
                            Karte
                          </a>
                        </p>
                      )}
                      {/* Jede Pause als eigene Zeile im Stundenzettel. */}
                      {(s.breaks || []).map((b) => (
                        <p key={b.id} className="mt-0.5 text-[15px] font-medium text-soft">
                          ❚❚ Pause {timeLabel(b.startAt)}–{b.endAt ? timeLabel(b.endAt) : "…"} Uhr
                          {b.endAt
                            ? ` · ${formatDuration(new Date(b.endAt).getTime() - new Date(b.startAt).getTime())}`
                            : ""}
                          {b.startGeo ? " · Standort ✓" : ""}
                        </p>
                      ))}
                      {/* Feste Pausen-Dauer eines Nachtrags (Bündel 10). */}
                      {s.breakMinutesFixed ? (
                        <p className="mt-0.5 text-[15px] font-medium text-soft">
                          ❚❚ Pause · {formatDuration(s.breakMinutesFixed * 60000)} (Nachtrag)
                        </p>
                      ) : null}
                      {s.offline && <p className="mt-0.5 text-[15px] text-faint">Offline</p>}
                      {s.approval?.status === "freigegeben" && (
                        <p className="mt-0.5 text-[15px] font-semibold text-live">
                          Freigegeben{s.approval.byName ? ` von ${s.approval.byName}` : ""}
                        </p>
                      )}
                      {s.approval?.status === "zurueck" && (
                        <p className="mt-0.5 text-[15px] font-semibold text-warn">
                          Zurückgeschickt{s.approval.comment ? `: „${s.approval.comment}"` : ""}
                        </p>
                      )}
                      {s.closeout && (
                        <p className="mt-0.5 text-[15px] text-soft">
                          Abschluss: {CONDITION_LABELS[s.closeout.condition]}
                          {s.closeout.note ? ` — „${s.closeout.note}"` : ""}
                        </p>
                      )}
                      {s.story && s.story.length > 0 && (
                        <div className="mt-3">
                          <StoryTimeline moments={s.story} />
                        </div>
                      )}
                    </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {offset === 0 && (
        <div className="mt-8 flex items-center justify-between gap-3">
          <p className="text-[17px] font-semibold tracking-tight">Wochenbericht</p>
          <button
            onClick={sendWeeklyReport}
            disabled={reportState === "sending" || reportState === "sent"}
            className="shrink-0 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper transition hover:opacity-90 disabled:opacity-50"
          >
            {reportState === "sending" ? "Sendet …" : reportState === "sent" ? "Gesendet" : "Senden"}
          </button>
        </div>
      )}
      {reportState === "failed" && (
        <div className="mt-3">
          <ErrorNote>Versand ging nicht — Mail-Schlüssel fehlt.</ErrorNote>
        </div>
      )}
    </section>
  );
}

/** Große Dauer: Ziffern groß, „h"/„min" klein dahinter, nie umbrochen
    (13.12.2026 — „3 h 31 / min" brach am Handy in zwei Zeilen). */
function BigDuration({ ms }: { ms: number }) {
  const min = Math.round(ms / 60000);
  const h = Math.floor(min / 60);
  const m = min % 60;
  const unit = "ml-0.5 mr-1.5 text-[0.5em] font-bold tracking-normal last:mr-0";
  return (
    <>
      {h > 0 && (
        <>
          {h}
          <span className={unit}>h</span>
        </>
      )}
      {h > 0 ? String(m).padStart(2, "0") : m}
      <span className={unit}>min</span>
    </>
  );
}
