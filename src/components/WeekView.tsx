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
        <h2 className="text-headline font-bold tracking-tight">Stundenzettel</h2>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setOffset((o) => o - 1)}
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
            onClick={() => setOffset((o) => o + 1)}
            aria-label="Nächste Woche"
            className="grid h-10 w-10 place-items-center rounded-full bg-fill transition hover:bg-line active:scale-95"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      </div>
      <p className="mt-2 text-[16px] font-semibold tracking-tight text-soft">{rangeLabel}</p>

      {/* Nachtragen steht oben (13.12.2026): man braucht es oft. */}
      <Nachtrag className="mt-6" />

      {/* Arbeitszeit + Pausenzeit: beide GROSS und leicht farbig in
          eigenem Container (Ansage Stefan, 23:56 Uhr). */}
      <div className="mt-8 grid grid-cols-2 gap-3">
        <div className="rounded-card bg-primary/10 px-5 py-4">
          <p className="whitespace-nowrap text-[34px] font-bold leading-none tabular-nums tracking-tight text-primary">
            <BigDuration ms={totalMs} />
          </p>
          <p className="mt-2 text-[15px] font-semibold text-primary">Arbeitszeit</p>
        </div>
        <div className="rounded-card bg-pause/15 px-5 py-4">
          <p className="whitespace-nowrap text-[34px] font-bold leading-none tabular-nums tracking-tight text-warn">
            <BigDuration ms={totalBreakMs} />
          </p>
          <p className="mt-2 text-[15px] font-semibold text-warn">Pausenzeit</p>
        </div>
      </div>

      <ul className="mt-8 flex flex-col">
        {days.map(({ date, ms, breakMs, count, dayShifts }) => {
          const isToday = sameDay(date, today);
          const key = date.toISOString();
          const isOpen = openDay === key;
          // Tagesbalken nur, wenn es etwas zu zeigen gibt (keine leeren
          // Balken-Flächen an leeren Tagen). Farbe = Tages-Status:
          // Pause hier GRAU (Ansage 11.12.2026), läuft = Blau, fertig = Grün.
          const barClass = dayShifts.some((s) => s.status === "paused")
            ? "bg-soft"
            : dayShifts.some((s) => s.status === "running")
              ? "bg-primary"
              : dayShifts.length > 0
                ? "bg-live"
                : "bg-ink";
          const wd = date.toLocaleDateString("de-DE", { weekday: "short" }).replace(".", "");
          const empty = dayShifts.length === 0;
          const meta = [
            dayShifts.some((s) => isOverlong(s)) ? "Läuft seit über 14 h, beenden?" : "",
            count === 1 ? "1 Schicht" : count > 1 ? `${count} Schichten` : "",
            breakMs >= 60000 ? `Pause ${formatDuration(breakMs)}` : "",
          ].filter(Boolean).join(", ");
          return (
            <li key={key} className={empty ? "py-1.5" : "py-2.5"}>
              {/* Klarer (13.12.2026, Stefan: „besser klarer darstellen"):
                  links ein fester Datumsblock (Wochentag klein, Tag groß,
                  heute gefüllt), Mitte Balken und eine kurze Zeile, rechts
                  die Summe. Nichts bricht um, leere Tage bleiben leise. */}
              <button
                onClick={() => !empty && setOpenDay(isOpen ? null : key)}
                className={`flex w-full items-center gap-4 text-left ${empty ? "cursor-default" : ""}`}
                aria-expanded={empty ? undefined : isOpen}
                aria-label={`${date.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}${empty ? ", frei" : `, ${formatDuration(ms)}`}`}
              >
                <span
                  className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl leading-none ${
                    isToday ? "bg-primary text-white" : empty ? "text-faint" : "bg-fill text-ink"
                  }`}
                >
                  <span className="flex flex-col items-center gap-0.5">
                    <span className={`text-[14px] font-semibold ${isToday ? "text-white/85" : empty ? "" : "text-soft"}`}>{wd}</span>
                    <span className="text-[19px] font-bold tabular-nums tracking-tight">{date.getDate()}</span>
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  {empty ? (
                    <span className="text-[15px] font-medium text-faint">{isToday ? "Heute noch nichts erfasst" : "Frei"}</span>
                  ) : (
                    <>
                      <span className="block h-2 overflow-hidden rounded-full bg-fill">
                        <span
                          className={`block h-full rounded-full transition-all ${barClass}`}
                          style={{ width: `${Math.max(4, Math.round((ms / maxMs) * 100))}%` }}
                        />
                      </span>
                      <span className="mt-1.5 block truncate text-[14px] font-medium text-soft">
                        {isToday ? `Heute${meta ? `, ${meta}` : ""}` : meta}
                      </span>
                    </>
                  )}
                </span>
                {!empty && (
                  <span className="shrink-0 text-[17px] font-bold tabular-nums tracking-tight">{formatDuration(ms)}</span>
                )}
              </button>
              {isOpen && dayShifts.length > 0 && (
                <div className="mt-3 flex flex-col gap-5 pl-16">
                  {dayShifts.map((s) => (
                    <div key={s.id}>
                      <p className="text-[15px] font-semibold tracking-tight">
                        {s.label || "Schicht"} · {timeLabel(s.startAt)}–{s.endAt ? timeLabel(s.endAt) : "…"} Uhr ·{" "}
                        {formatDuration(netMs(s))}
                        {s.lateEntry && (
                          <span className="ml-2 rounded-full px-2 py-0.5 align-middle text-[14px] font-bold tg tg-violet">
                            Nachtrag
                          </span>
                        )}
                      </p>
                      {/* Start-Standorte der Schicht (Bündel 11): je
                          Start eine Zeile — Objekt/Adresse oder
                          Koordinaten, dazu der Karten-Link. */}
                      {s.startGeo && (
                        <p className="mt-0.5 text-[14px] text-faint">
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
                        <p className="mt-0.5 text-[14px] text-faint">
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
                        <p key={b.id} className="mt-0.5 text-[14px] font-medium text-soft">
                          ❚❚ Pause {timeLabel(b.startAt)}–{b.endAt ? timeLabel(b.endAt) : "…"} Uhr
                          {b.endAt
                            ? ` · ${formatDuration(new Date(b.endAt).getTime() - new Date(b.startAt).getTime())}`
                            : ""}
                          {b.startGeo ? " · Standort ✓" : ""}
                        </p>
                      ))}
                      {/* Feste Pausen-Dauer eines Nachtrags (Bündel 10). */}
                      {s.breakMinutesFixed ? (
                        <p className="mt-0.5 text-[14px] font-medium text-soft">
                          ❚❚ Pause · {formatDuration(s.breakMinutesFixed * 60000)} (Nachtrag)
                        </p>
                      ) : null}
                      {s.offline && <p className="mt-0.5 text-[14px] text-faint">Offline</p>}
                      {s.approval?.status === "freigegeben" && (
                        <p className="mt-0.5 text-[14px] font-semibold text-live">
                          Freigegeben{s.approval.byName ? ` von ${s.approval.byName}` : ""}
                        </p>
                      )}
                      {s.approval?.status === "zurueck" && (
                        <p className="mt-0.5 text-[14px] font-semibold text-warn">
                          Zurückgeschickt{s.approval.comment ? `: „${s.approval.comment}"` : ""}
                        </p>
                      )}
                      {s.closeout && (
                        <p className="mt-0.5 text-[14px] text-soft">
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
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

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
