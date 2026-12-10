"use client";

import { useEffect, useMemo, useState } from "react";
import { ABSENCE_LABELS, formatDuration, netMs, type Absence, type ScheduleEntry, type Shift } from "@/lib/types";
import AvailabilityView from "./AvailabilityView";
import SwapBoard from "./SwapBoard";

const inputCls =
  "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70";

function dateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function todayStr(): string {
  return dateStr(new Date());
}
function dateLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}
function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}
function plannedMinutes(e: ScheduleEntry): number | null {
  if (!e.endTime) return null;
  const [sh, sm] = e.startTime.split(":").map(Number);
  const [eh, em] = e.endTime.split(":").map(Number);
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : null;
}

export default function ScheduleView({ shifts }: { shifts: Shift[] }) {
  const [entries, setEntries] = useState<ScheduleEntry[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [mode, setMode] = useState<"monat" | "tag">("monat");
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selected, setSelected] = useState(todayStr());
  const [date, setDate] = useState(todayStr());
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("");
  const [title, setTitle] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  async function load() {
    const res = await fetch("/api/schedule", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setEntries((await res.json()).entries || []);
    // Eigene Abwesenheiten als Kalender-Markierung (genehmigt + beantragt).
    const abs = await fetch("/api/absences", { cache: "no-store" }).catch(() => null);
    if (abs?.ok) {
      const data = await abs.json();
      const myEmail = String(data.me?.email || "").toLowerCase();
      setAbsences(
        (data.absences || []).filter(
          (a: Absence) => a.userEmail.toLowerCase() === myEmail && a.status !== "abgelehnt",
        ),
      );
    }
  }
  useEffect(() => {
    void load();
  }, []);

  const absenceOn = (date: string) => absences.find((a) => a.from <= date && date <= a.to);

  async function create() {
    if (!title.trim()) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, startTime, endTime: endTime || undefined, title, label }),
    }).catch(() => null);
    if (res?.ok) {
      setTitle("");
      setLabel("");
      setEndTime("");
      setSelected(date);
      await load();
    } else {
      setHint("Das hat gerade nicht geklappt.");
    }
    setBusy(false);
  }

  async function remove(id: string) {
    setBusy(true);
    await fetch("/api/schedule", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "delete" }),
    }).catch(() => undefined);
    await load();
    setBusy(false);
  }

  const planByDate = useMemo(() => {
    const map = new Map<string, ScheduleEntry[]>();
    for (const e of entries) map.set(e.date, [...(map.get(e.date) || []), e]);
    return map;
  }, [entries]);

  const shiftsByDate = useMemo(() => {
    const map = new Map<string, Shift[]>();
    for (const s of shifts) {
      const key = dateStr(new Date(s.startAt));
      map.set(key, [...(map.get(key) || []), s]);
    }
    return map;
  }, [shifts]);

  const cells = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1);
    const lead = (first.getDay() + 6) % 7; // Montag = 0
    const start = new Date(first);
    start.setDate(1 - lead);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursor]);

  const monthName = new Date(cursor.year, cursor.month, 1).toLocaleDateString("de-DE", {
    month: "long",
    year: "numeric",
  });

  function moveMonth(delta: number) {
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function shiftDay(delta: number) {
    const d = new Date(`${selected}T12:00:00`);
    d.setDate(d.getDate() + delta);
    const key = dateStr(d);
    setSelected(key);
    setDate(key);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  }

  const reminders = useMemo(() => {
    const out: string[] = [];
    const now = new Date();
    const today = todayStr();
    const hasActive = shifts.some((s) => s.status === "running" || s.status === "paused");
    const stampedToday = shifts.some((s) => dateStr(new Date(s.startAt)) === today);
    for (const e of entries) {
      if (e.date < today) continue;
      const start = new Date(`${e.date}T${e.startTime}:00`);
      if (e.date === today && !hasActive && !stampedToday && start.getTime() < now.getTime() - 30 * 60000) {
        out.push(`Nicht eingestempelt? „${e.title}" war für heute ${e.startTime} Uhr geplant.`);
      } else if (start.getTime() >= now.getTime() && start.getTime() - now.getTime() < 24 * 3600000) {
        out.push(
          `Nächster Einsatz: „${e.title}" — ${e.date === today ? "heute" : "morgen"} um ${e.startTime} Uhr${e.label ? ` · ${e.label}` : ""}.`,
        );
        break;
      }
    }
    return out;
  }, [entries, shifts]);

  const dayPlan = planByDate.get(selected) || [];
  const dayShifts = (shiftsByDate.get(selected) || []).sort((a, b) => a.startAt.localeCompare(b.startAt));
  const dayActualMs = dayShifts.filter((s) => s.status === "done").reduce((sum, s) => sum + netMs(s), 0);
  const dayPlannedMin = dayPlan.reduce((sum, e) => sum + (plannedMinutes(e) || 0), 0);

  return (
    <>
    <section className="lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-x-12">
      {/* Monatskalender auf Weiß — Tage farbig markiert (Bündel 3):
          Primär = Putzplan, Schwarz = gestempelt, Amber = Abwesenheit */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-headline font-bold tracking-tight">Kalender</h2>
          <div className="flex rounded-full bg-fill p-1" role="tablist" aria-label="Ansicht">
            {(["monat", "tag"] as const).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition ${
                  mode === m ? "bg-primary text-white" : "text-soft hover:text-ink"
                }`}
              >
                {m === "monat" ? "Monat" : "Tag"}
              </button>
            ))}
          </div>
        </div>
        {mode === "monat" && (
        <>
        <div className="mt-5 flex items-center justify-between">
          <span className="text-[15px] font-semibold">{monthName}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => moveMonth(-1)}
              aria-label="Voriger Monat"
              className="flex h-9 w-9 items-center justify-center rounded-full text-lg ring-1 ring-line transition hover:bg-fill"
            >
              ‹
            </button>
            <button
              onClick={() => moveMonth(1)}
              aria-label="Nächster Monat"
              className="flex h-9 w-9 items-center justify-center rounded-full text-lg ring-1 ring-line transition hover:bg-fill"
            >
              ›
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-7 text-center text-[12px] font-semibold uppercase tracking-wider text-faint">
          {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => (
            <span key={d} className="py-1">{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d) => {
            const key = dateStr(d);
            const inMonth = d.getMonth() === cursor.month;
            const isToday = key === todayStr();
            const isSelected = key === selected;
            const hasPlan = planByDate.has(key);
            const hasDone = (shiftsByDate.get(key) || []).some((s) => s.status === "done");
            const hasPlanTask = (planByDate.get(key) || []).some((e) => e.planId);
            const absence = absenceOn(key);
            return (
              <button
                key={key}
                onClick={() => {
                  setSelected(key);
                  setDate(key);
                }}
                className="relative flex h-12 flex-col items-center justify-center gap-0.5"
                aria-label={key}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-[15px] tabular-nums transition ${
                    isToday
                      ? "bg-primary font-bold text-white"
                      : hasPlan
                        ? "font-semibold ring-1 ring-primary/50"
                        : ""
                  } ${isSelected && !isToday ? "bg-primary-faint" : ""} ${inMonth ? "" : "opacity-35"}`}
                >
                  {d.getDate()}
                </span>
                <span className="flex h-1.5 items-center gap-1" aria-hidden>
                  {hasPlanTask && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                  {hasDone && <span className="h-1.5 w-1.5 rounded-full bg-ink" />}
                  {absence && <span className="h-1.5 w-1.5 rounded-full bg-pause" />}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] font-medium text-soft">
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Putzplan</span>
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-ink" /> Gestempelt</span>
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-pause" /> Abwesenheit</span>
        </p>
        </>
        )}
        {mode === "tag" && (
          <div className="mt-5 flex items-center justify-between">
            <button
              onClick={() => shiftDay(-1)}
              aria-label="Voriger Tag"
              className="flex h-9 w-9 items-center justify-center rounded-full text-lg ring-1 ring-line transition hover:bg-fill"
            >
              ‹
            </button>
            <span className="text-[15px] font-semibold">{dateLabel(selected)}</span>
            <button
              onClick={() => shiftDay(1)}
              aria-label="Nächster Tag"
              className="flex h-9 w-9 items-center justify-center rounded-full text-lg ring-1 ring-line transition hover:bg-fill"
            >
              ›
            </button>
          </div>
        )}
      </div>

      <div>
      {reminders.length > 0 && (
        <div className="mt-5 flex flex-col gap-2 lg:mt-0">
          {reminders.map((r) => (
            <p key={r} className="rounded-card px-5 py-4 text-sm font-medium ring-1 ring-line">
              {r}
            </p>
          ))}
        </div>
      )}

      {/* Tages-Details: Soll + Ist */}
      <div className="mt-8">
        <h3 className="text-section font-bold tracking-tight">{dateLabel(selected)}</h3>
        {(() => {
          const absence = absenceOn(selected);
          if (!absence) return null;
          return (
            <p className="mt-3 inline-flex rounded-full bg-pause/10 px-3.5 py-1.5 text-[13px] font-semibold text-pause">
              Abwesend · {ABSENCE_LABELS[absence.kind]} · {absence.status === "genehmigt" ? "genehmigt" : "beantragt"}
            </p>
          );
        })()}
        {(dayPlannedMin > 0 || dayActualMs > 0) && (
          <p className="mt-1 text-sm text-soft">
            {dayPlannedMin > 0 && <>Soll {formatDuration(dayPlannedMin * 60000)}</>}
            {dayPlannedMin > 0 && dayActualMs > 0 && " · "}
            {dayActualMs > 0 && <>Ist {formatDuration(dayActualMs)}</>}
          </p>
        )}

        {dayPlan.length === 0 && dayShifts.length === 0 && (
          <p className="mt-3 text-sm text-faint">Für diesen Tag ist nichts geplant oder gestempelt.</p>
        )}

        {dayPlan.length > 0 && (
          <ul className="mt-3 flex flex-col gap-3">
            {dayPlan.map((e) => (
              <li key={e.id} className="rounded-card px-5 py-4 ring-1 ring-line">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold tracking-tight">{e.title}</span>
                  <span className="text-[13px] tabular-nums text-faint">
                    {e.startTime}
                    {e.endTime ? `–${e.endTime}` : ""} Uhr
                  </span>
                </div>
                <p className="mt-1 text-sm text-soft">
                  Geplant{e.label ? ` · ${e.label}` : ""}
                  {plannedMinutes(e) ? ` · Soll ${formatDuration(plannedMinutes(e)! * 60000)}` : ""}
                  {e.assignedBy ? " · vom Admin geplant" : ""}
                  {e.planId && <span className="ml-2 rounded-full bg-secondary-soft px-2 py-0.5 text-[11px] font-bold text-secondary">Putzplan</span>}
                </p>
                <button
                  onClick={() => remove(e.id)}
                  disabled={busy}
                  className="mt-2 text-[13px] font-medium text-faint transition hover:text-danger"
                >
                  Entfernen
                </button>
              </li>
            ))}
          </ul>
        )}

        {dayShifts.length > 0 && (
          <ul className="mt-3 flex flex-col gap-3">
            {dayShifts.map((s) => (
              <li key={s.id} className="rounded-card px-5 py-4 ring-1 ring-line">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold tracking-tight">{s.label || "Schicht"}</span>
                  <span className="font-semibold tabular-nums">
                    {s.status === "done" ? formatDuration(netMs(s)) : "läuft …"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-soft">
                  Start {timeLabel(s.startAt)} Uhr · Finish {s.endAt ? `${timeLabel(s.endAt)} Uhr` : "—"}
                  {s.startGeo ? " · Standort ✓" : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Einsatz planen */}
      <div className="mt-10 flex flex-col gap-2 rounded-card p-5 ring-1 ring-line">
        <h3 className="text-base font-semibold tracking-tight">Einsatz planen</h3>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Was ist geplant? z. B. Fitnessstudio putzen" className={inputCls} />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} aria-label="Datum" />
        <div className="grid grid-cols-2 gap-2">
          <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputCls} aria-label="Start" />
          <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={inputCls} aria-label="Ende (optional)" />
        </div>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ort oder Kunde (optional)" className={inputCls} />
        <button
          onClick={create}
          disabled={busy || !title.trim()}
          className="mt-1 rounded-full bg-primary px-6 py-3 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
        >
          Einsatz planen
        </button>
        {hint && <p className="text-[13px] text-faint">{hint}</p>}
      </div>
      </div>
    </section>
    {/* Abwesenheiten sind jetzt ein eigener Bereich (Schnellzugriff auf
        der Home-Ansicht); hier bleiben Verfügbarkeit + Tausch-Börse. */}
    <AvailabilityView />
    <SwapBoard />
    </>
  );
}
