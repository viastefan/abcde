"use client";

import { useMemo, useState } from "react";
import { formatDuration, netMs, type Shift } from "@/lib/types";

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

export default function WeekView({ shifts }: { shifts: Shift[] }) {
  const [offset, setOffset] = useState(0); // Wochen relativ zu heute
  const [reportState, setReportState] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  async function sendWeeklyReport() {
    setReportState("sending");
    const res = await fetch("/api/reports/weekly", { method: "POST" }).catch(() => null);
    setReportState(res?.ok ? "sent" : "failed");
  }

  const { days, totalMs, rangeLabel } = useMemo(() => {
    const start = mondayOf(new Date());
    start.setDate(start.getDate() + offset * 7);
    const days: { date: Date; ms: number; count: number }[] = [];
    let total = 0;
    for (let i = 0; i < 7; i++) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      const dayShifts = shifts.filter((s) => sameDay(new Date(s.startAt), date));
      const ms = dayShifts.reduce((sum, s) => sum + netMs(s), 0);
      days.push({ date, ms, count: dayShifts.length });
      total += ms;
    }
    const end = days[6].date;
    const fmt = (d: Date) => d.toLocaleDateString("de-DE", { day: "numeric", month: "short" });
    return { days, totalMs: total, rangeLabel: `${fmt(start)} – ${fmt(end)}` };
  }, [shifts, offset]);

  const maxMs = Math.max(...days.map((d) => d.ms), 1);
  const workedDays = days.filter((d) => d.ms > 0).length;
  const today = new Date();

  return (
    <section className="pb-16">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight">Woche</h2>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setOffset((o) => o - 1)}
            aria-label="Vorige Woche"
            className="rounded-full bg-neutral-100 px-3 py-1.5 text-sm font-medium transition hover:bg-neutral-200"
          >
            ←
          </button>
          <button
            onClick={() => setOffset(0)}
            disabled={offset === 0}
            className="rounded-full bg-neutral-100 px-3 py-1.5 text-sm font-medium transition hover:bg-neutral-200 disabled:opacity-40"
          >
            Heute
          </button>
          <button
            onClick={() => setOffset((o) => o + 1)}
            aria-label="Nächste Woche"
            className="rounded-full bg-neutral-100 px-3 py-1.5 text-sm font-medium transition hover:bg-neutral-200"
          >
            →
          </button>
        </div>
      </div>
      <p className="mt-1 text-sm text-neutral-400">{rangeLabel}</p>

      <div className="mt-5 rounded-[28px] bg-neutral-50 px-6 py-6 text-center">
        <p className="text-5xl font-bold tabular-nums tracking-tight">{formatDuration(totalMs)}</p>
        <p className="mt-2 text-sm text-neutral-500">
          in dieser Woche{workedDays > 0 ? ` · an ${workedDays} ${workedDays === 1 ? "Tag" : "Tagen"} gearbeitet` : ""}
        </p>
      </div>

      {offset === 0 && (
        <div className="mt-5 flex items-center justify-between rounded-3xl bg-neutral-50 px-5 py-4">
          <p className="text-sm text-neutral-500">
            {reportState === "sent"
              ? "Wochenbericht ist unterwegs zu deiner E-Mail."
              : reportState === "failed"
                ? "Versand ging nicht — Mail-Schlüssel fehlt im Projekt oder es gab ein Problem."
                : "Wochenbericht automatisch per Mail an dich senden."}
          </p>
          <button
            onClick={sendWeeklyReport}
            disabled={reportState === "sending" || reportState === "sent"}
            className="ml-3 shrink-0 rounded-full bg-neutral-900 px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-neutral-700 disabled:opacity-50"
          >
            {reportState === "sending" ? "Sendet …" : "Senden"}
          </button>
        </div>
      )}

      <ul className="mt-5 flex flex-col gap-2">
        {days.map(({ date, ms, count }) => {
          const isToday = sameDay(date, today);
          return (
            <li key={date.toISOString()} className="rounded-3xl bg-neutral-50 px-5 py-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className={`font-medium tracking-tight ${isToday ? "text-neutral-900" : "text-neutral-600"}`}>
                  {date.toLocaleDateString("de-DE", { weekday: "long" })}
                  {isToday ? " · heute" : ""}
                </span>
                <span className="text-sm tabular-nums text-neutral-500">
                  {ms > 0 ? formatDuration(ms) : "—"}
                  {count > 1 ? ` · ${count} Schichten` : ""}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200/70">
                <div
                  className="h-full rounded-full bg-neutral-900 transition-all"
                  style={{ width: `${Math.round((ms / maxMs) * 100)}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
