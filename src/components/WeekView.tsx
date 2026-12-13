"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { coordsText, osmPointUrl, siteMatchFor } from "@/lib/geo";
import {
  breakMsTotal,
  CONDITION_LABELS,
  CORRECTION_STATUS_LABELS,
  formatDuration,
  netMs,
  type JobSite,
  type Shift,
  type TimeCorrection,
} from "@/lib/types";
import { StoryTimeline } from "./SessionStory";
import { ErrorNote } from "./UiStates";

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/60";
const labelCls = "mb-1.5 block text-[14px] font-semibold text-soft";

function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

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
  // Zeit-Nachtrag (Bündel 10): eigene Anträge + Einreich-Formular.
  const [corrections, setCorrections] = useState<TimeCorrection[]>([]);
  const [showCorrForm, setShowCorrForm] = useState(false);
  const [corrBusy, setCorrBusy] = useState(false);
  const [corrError, setCorrError] = useState<string | null>(null);
  const [corrForm, setCorrForm] = useState(() => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    return { date: localDateStr(y), label: "", startTime: "08:00", endTime: "16:00", breakMinutes: "30", reason: "" };
  });

  const loadCorrections = useCallback(async () => {
    const res = await fetch("/api/corrections", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setCorrections((await res.json()).corrections || []);
  }, []);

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

  useEffect(() => {
    void loadCorrections();
  }, [loadCorrections]);

  // Einstieg oben in der Zeiten-Ansicht (Stefan, 22:12 Uhr): Der
  // „Nachtrag einreichen"-Knopf in der Uhr-Ansicht feuert dieses
  // Ereignis — Formular klappt auf und scrollt in den Blick.
  useEffect(() => {
    const open = () => {
      setShowCorrForm(true);
      window.setTimeout(() => {
        document.getElementById("nachtrag-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    };
    window.addEventListener("schifta:open-nachtrag", open);
    return () => window.removeEventListener("schifta:open-nachtrag", open);
  }, []);

  async function submitCorrection() {
    if (corrBusy) return;
    setCorrBusy(true);
    setCorrError(null);
    const res = await fetch("/api/corrections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: corrForm.date,
        label: corrForm.label.trim() || undefined,
        startTime: corrForm.startTime,
        endTime: corrForm.endTime,
        breakMinutes: Number(corrForm.breakMinutes) || 0,
        reason: corrForm.reason.trim(),
      }),
    }).catch(() => null);
    setCorrBusy(false);
    if (!res?.ok) {
      setCorrError((res && (await res.json().catch(() => null))?.error) || "Einreichen ging nicht.");
      return;
    }
    setShowCorrForm(false);
    setCorrForm((f) => ({ ...f, label: "", reason: "" }));
    await loadCorrections();
  }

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
      const dayShifts = shifts
        .filter((s) => sameDay(new Date(s.startAt), date))
        .sort((a, b) => a.startAt.localeCompare(b.startAt));
      const ms = dayShifts.reduce((sum, s) => sum + netMs(s), 0);
      const breakMs = dayShifts.reduce((sum, s) => sum + breakMsTotal(s), 0);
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

      <ul className="mt-8 flex flex-col lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-14">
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
          return (
            <li key={key} className=" py-4">
              <button
                onClick={() => setOpenDay(isOpen ? null : key)}
                className="w-full text-left"
                aria-expanded={isOpen}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className={`text-[17px] font-semibold tracking-tight ${isToday ? "" : "text-soft"}`}>
                    {date.toLocaleDateString("de-DE", { weekday: "long" })}
                    {/* Datum deutlich hervorgehoben (Stefan, 23:56 Uhr). */}
                    <span className="ml-2 text-[19px] font-bold text-ink">
                      {date.toLocaleDateString("de-DE", { day: "numeric", month: "short" })}
                    </span>
                    {isToday && (
                      <span className="ml-2 rounded-full bg-primary px-2 py-0.5 align-middle text-[14px] font-bold text-white">
                        Heute
                      </span>
                    )}
                  </span>
                  <span className="text-sm tabular-nums text-soft">
                    {/* Tages-Summe als stärkste Zahl der Zeile (Bündel 5:
                        Zahlen-Hierarchie geschärft), Rest bleibt leise.
                        Pause in Grau (Ansage 11.12.2026). */}
                    <span className="text-[16px] font-bold tabular-nums text-ink">
                      {ms > 0 ? formatDuration(ms) : "—"}
                    </span>
                    {breakMs > 0 && <span> · Pause {formatDuration(breakMs)}</span>}
                    {count > 1 ? ` · ${count} Schichten` : ""}
                  </span>
                </div>
                {ms > 0 && (
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-fill">
                    <div
                      className={`h-full rounded-full transition-all ${barClass}`}
                      style={{ width: `${Math.round((ms / maxMs) * 100)}%` }}
                    />
                  </div>
                )}
              </button>
              {isOpen && dayShifts.length > 0 && (
                <div className="mt-4 flex flex-col gap-5">
                  {dayShifts.map((s) => (
                    <div key={s.id}>
                      <p className="text-[15px] font-semibold tracking-tight">
                        {s.label || "Schicht"} · {timeLabel(s.startAt)}–{s.endAt ? timeLabel(s.endAt) : "…"} Uhr ·{" "}
                        {formatDuration(netMs(s))}
                        {s.lateEntry && (
                          <span className="ml-2 rounded-full bg-secondary-soft px-2 py-0.5 align-middle text-[14px] font-bold text-secondary">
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

      {/* ── Zeit nachtragen (Bündel 10) ─────────────────────────────── */}
      <div className="mt-10">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[17px] font-semibold tracking-tight">Zeit nachtragen</p>
          {!showCorrForm && (
            <button
              onClick={() => setShowCorrForm(true)}
              className="shrink-0 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/80"
            >
              Nachtrag einreichen
            </button>
          )}
        </div>

        <div id="nachtrag-form">{showCorrForm && (
          <div className="mt-4 rounded-card bg-white p-5 card-soft">
            <div className="flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="nc-date">Datum</label>
                  <input id="nc-date" type="date" value={corrForm.date} max={localDateStr(new Date())} onChange={(e) => setCorrForm({ ...corrForm, date: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="nc-label">Objekt / Einsatz</label>
                  <input id="nc-label" value={corrForm.label} onChange={(e) => setCorrForm({ ...corrForm, label: e.target.value })} placeholder="Optional" className={inputCls} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelCls} htmlFor="nc-start">Start</label>
                  <input id="nc-start" type="time" value={corrForm.startTime} onChange={(e) => setCorrForm({ ...corrForm, startTime: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="nc-end">Ende</label>
                  <input id="nc-end" type="time" value={corrForm.endTime} onChange={(e) => setCorrForm({ ...corrForm, endTime: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="nc-break">Pause (Min.)</label>
                  <input id="nc-break" type="number" min={0} max={480} value={corrForm.breakMinutes} onChange={(e) => setCorrForm({ ...corrForm, breakMinutes: e.target.value })} className={inputCls} />
                </div>
              </div>
              <div>
                <label className={labelCls} htmlFor="nc-reason">Grund</label>
                <input id="nc-reason" value={corrForm.reason} onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })} placeholder="z. B. Schichtstart vergessen" className={inputCls} />
              </div>
            </div>
            {corrError && (
              <div className="mt-3">
                <ErrorNote>{corrError}</ErrorNote>
              </div>
            )}
            <div className="mt-5 flex gap-2">
              <button onClick={() => setShowCorrForm(false)} className="flex-1 rounded-full bg-fill py-3 text-base font-semibold transition hover:bg-line">
                Abbrechen
              </button>
              <button
                onClick={() => void submitCorrection()}
                disabled={corrBusy || !corrForm.reason.trim()}
                className="flex-1 rounded-full bg-primary py-3 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
              >
                {corrBusy ? "Sendet …" : "Einreichen"}
              </button>
            </div>
          </div>
        )}</div>

        {corrections.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2.5">
            {corrections.slice(0, 6).map((c) => (
              <li key={c.id} className="flex items-center gap-3 rounded-panel bg-fill px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold tracking-tight">
                    {new Date(`${c.date}T12:00:00`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })} ·{" "}
                    {c.startTime}–{c.endTime} Uhr{c.label ? ` · ${c.label}` : ""}
                  </span>
                  <span className="block truncate text-[14px] text-faint">
                    „{c.reason}"
                    {c.status === "abgelehnt" && c.decisionNote ? ` — Admin: „${c.decisionNote}"` : ""}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[14px] font-bold ${
                    c.status === "ausstehend"
                      ? "bg-pause/15 text-warn"
                      : c.status === "freigegeben"
                        ? "bg-live/15 text-live"
                        : "bg-danger/10 text-danger"
                  }`}
                >
                  {CORRECTION_STATUS_LABELS[c.status]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {offset === 0 && (
        <div className="mt-8 flex items-center justify-between gap-3">
          <p className="text-[17px] font-semibold tracking-tight">Wochenbericht</p>
          <button
            onClick={sendWeeklyReport}
            disabled={reportState === "sending" || reportState === "sent"}
            className="shrink-0 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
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
