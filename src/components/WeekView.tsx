"use client";

import { useMemo, useState } from "react";
import { CONDITION_LABELS, formatDuration, netMs, type Shift } from "@/lib/types";
import { StoryTimeline } from "./SessionStory";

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

export default function WeekView({ shifts }: { shifts: Shift[] }) {
  const [offset, setOffset] = useState(0); // Wochen relativ zu heute
  const [reportState, setReportState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [openDay, setOpenDay] = useState<string | null>(null);

  async function sendWeeklyReport() {
    setReportState("sending");
    const res = await fetch("/api/reports/weekly", { method: "POST" }).catch(() => null);
    setReportState(res?.ok ? "sent" : "failed");
  }

  const { days, totalMs, rangeLabel } = useMemo(() => {
    const start = mondayOf(new Date());
    start.setDate(start.getDate() + offset * 7);
    const days: { date: Date; ms: number; count: number; dayShifts: Shift[] }[] = [];
    let total = 0;
    for (let i = 0; i < 7; i++) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      const dayShifts = shifts
        .filter((s) => sameDay(new Date(s.startAt), date))
        .sort((a, b) => a.startAt.localeCompare(b.startAt));
      const ms = dayShifts.reduce((sum, s) => sum + netMs(s), 0);
      days.push({ date, ms, count: dayShifts.length, dayShifts });
      total += ms;
    }
    const end = days[6].date;
    const fmt = (d: Date) => d.toLocaleDateString("de-DE", { day: "numeric", month: "short" });
    return { days, totalMs: total, rangeLabel: `${fmt(start)} – ${fmt(end)}` };
  }, [shifts, offset]);

  const maxMs = Math.max(...days.map((d) => d.ms), 1);
  const today = new Date();

  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="text-headline font-bold tracking-tight">Woche</h2>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setOffset((o) => o - 1)}
            aria-label="Vorige Woche"
            className="rounded-full bg-fill px-3 py-1.5 text-sm font-medium transition hover:bg-line"
          >
            ←
          </button>
          <button
            onClick={() => setOffset(0)}
            disabled={offset === 0}
            className="rounded-full bg-fill px-3 py-1.5 text-sm font-medium transition hover:bg-line disabled:opacity-40"
          >
            Heute
          </button>
          <button
            onClick={() => setOffset((o) => o + 1)}
            aria-label="Nächste Woche"
            className="rounded-full bg-fill px-3 py-1.5 text-sm font-medium transition hover:bg-line"
          >
            →
          </button>
        </div>
      </div>
      <p className="mt-2 text-sm text-faint">{rangeLabel}</p>

      <p className="mt-8 text-hero font-bold leading-none tabular-nums tracking-tight">{formatDuration(totalMs)}</p>

      <ul className="mt-8 flex flex-col lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-14">
        {days.map(({ date, ms, count, dayShifts }) => {
          const isToday = sameDay(date, today);
          const key = date.toISOString();
          const isOpen = openDay === key;
          const hasStory = dayShifts.some((s) => s.story && s.story.length > 0);
          // Tagesbalken in der Statusfarbe (wie PlanDs Tages-Statuspunkte):
          // Pause = Amber, läuft = Blau, alles fertig = Grün, sonst Schwarz.
          const barClass = dayShifts.some((s) => s.status === "paused")
            ? "bg-pause"
            : dayShifts.some((s) => s.status === "running")
              ? "bg-accent"
              : dayShifts.length > 0
                ? "bg-live"
                : "bg-ink";
          return (
            <li key={key} className="border-b border-fill py-4">
              <button
                onClick={() => setOpenDay(isOpen ? null : key)}
                className="w-full text-left"
                aria-expanded={isOpen}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className={`text-[17px] font-semibold tracking-tight ${isToday ? "" : "text-soft"}`}>
                    {date.toLocaleDateString("de-DE", { weekday: "long" })}
                    {isToday ? " · heute" : ""}
                  </span>
                  <span className="text-sm tabular-nums text-soft">
                    {ms > 0 ? formatDuration(ms) : "—"}
                    {count > 1 ? ` · ${count} Schichten` : ""}
                    {hasStory ? " · Story" : ""}
                  </span>
                </div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-fill">
                  <div
                    className={`h-full rounded-full transition-all ${barClass}`}
                    style={{ width: `${Math.round((ms / maxMs) * 100)}%` }}
                  />
                </div>
              </button>
              {isOpen && dayShifts.length > 0 && (
                <div className="mt-4 flex flex-col gap-5">
                  {dayShifts.map((s) => (
                    <div key={s.id}>
                      <p className="text-[15px] font-semibold tracking-tight">
                        {s.label || "Schicht"} · {timeLabel(s.startAt)}–{s.endAt ? timeLabel(s.endAt) : "…"} Uhr ·{" "}
                        {formatDuration(netMs(s))}
                      </p>
                      {s.offline && <p className="mt-0.5 text-[13px] text-faint">Offline erfasst</p>}
                      {s.approval?.status === "freigegeben" && (
                        <p className="mt-0.5 text-[13px] font-semibold text-live">
                          Freigegeben{s.approval.byName ? ` von ${s.approval.byName}` : ""}
                        </p>
                      )}
                      {s.approval?.status === "zurueck" && (
                        <p className="mt-0.5 text-[13px] font-semibold text-warn">
                          Zurückgeschickt{s.approval.comment ? `: „${s.approval.comment}"` : ""} — bitte korrigieren
                        </p>
                      )}
                      {s.closeout && (
                        <p className="mt-0.5 text-[13px] text-soft">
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
            className="shrink-0 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
          >
            {reportState === "sending" ? "Sendet …" : reportState === "sent" ? "Gesendet" : "Per Mail senden"}
          </button>
        </div>
      )}
      {reportState === "failed" && (
        <p className="mt-2 text-[13px] text-danger">
          Versand ging nicht — der Mail-Schlüssel ist im Projekt noch nicht hinterlegt.
        </p>
      )}
    </section>
  );
}
