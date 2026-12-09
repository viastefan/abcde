"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDuration, netMs, type ScheduleEntry, type Shift } from "@/lib/types";

const inputCls =
  "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-neutral-200 placeholder:text-neutral-400 focus:ring-2 focus:ring-neutral-900/70";

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dateLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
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
  }
  useEffect(() => {
    void load();
  }, []);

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

  const actualByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of shifts) {
      if (s.status !== "done") continue;
      const d = new Date(s.startAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      map.set(key, (map.get(key) || 0) + netMs(s));
    }
    return map;
  }, [shifts]);

  const reminders = useMemo(() => {
    const out: string[] = [];
    const now = new Date();
    const today = todayStr();
    const hasActive = shifts.some((s) => s.status === "running" || s.status === "paused");
    const stampedToday = shifts.some((s) => {
      const d = new Date(s.startAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return key === today;
    });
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

  const upcoming = entries.filter((e) => e.date >= todayStr());
  const past = entries.filter((e) => e.date < todayStr()).slice(-5).reverse();

  const renderEntry = (e: ScheduleEntry) => {
    const planned = plannedMinutes(e);
    const actual = actualByDate.get(e.date);
    return (
      <li key={e.id} className="rounded-3xl bg-neutral-50 px-5 py-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-semibold tracking-tight">{e.title}</span>
          <span className="text-[13px] text-neutral-400">{dateLabel(e.date)}</span>
        </div>
        <p className="mt-1 text-sm text-neutral-500">
          {e.startTime}
          {e.endTime ? `–${e.endTime}` : ""} Uhr{e.label ? ` · ${e.label}` : ""}
          {planned ? ` · Soll ${formatDuration(planned * 60000)}` : ""}
          {actual !== undefined && actual > 0 ? ` · Ist ${formatDuration(actual)}` : ""}
          {e.date === todayStr() && actual === undefined ? " · noch nichts gestempelt" : ""}
        </p>
        <button
          onClick={() => remove(e.id)}
          disabled={busy}
          className="mt-2 text-[13px] font-medium text-neutral-400 transition hover:text-red-600"
        >
          Entfernen
        </button>
      </li>
    );
  };

  return (
    <section className="pb-16">
      <h2 className="text-lg font-semibold tracking-tight">Kalender</h2>
      <p className="mt-1 text-sm text-neutral-400">Geplante Einsätze — mit Soll/Ist-Abgleich zu deinen Stempelzeiten.</p>

      {reminders.length > 0 && (
        <div className="mt-5 flex flex-col gap-2">
          {reminders.map((r) => (
            <p key={r} className="rounded-3xl bg-neutral-900 px-5 py-4 text-sm font-medium text-white">
              {r}
            </p>
          ))}
        </div>
      )}

      <div className="mt-6 flex flex-col gap-2 rounded-[28px] bg-neutral-50 p-5">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Was ist geplant? z. B. Fitnessstudio putzen" className={inputCls} />
        <div className="grid grid-cols-3 gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} aria-label="Datum" />
          <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputCls} aria-label="Start" />
          <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={inputCls} aria-label="Ende (optional)" />
        </div>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ort oder Kunde (optional)" className={inputCls} />
        <button
          onClick={create}
          disabled={busy || !title.trim()}
          className="mt-1 rounded-full bg-neutral-900 px-6 py-3 text-base font-semibold text-white transition hover:bg-neutral-700 disabled:opacity-50"
        >
          Einsatz planen
        </button>
        {hint && <p className="text-[13px] text-neutral-400">{hint}</p>}
      </div>

      {upcoming.length > 0 && (
        <>
          <h3 className="mt-8 text-base font-semibold tracking-tight">Bevorstehend</h3>
          <ul className="mt-3 flex flex-col gap-3">{upcoming.map(renderEntry)}</ul>
        </>
      )}
      {past.length > 0 && (
        <>
          <h3 className="mt-8 text-base font-semibold tracking-tight">Zuletzt geplant</h3>
          <ul className="mt-3 flex flex-col gap-3">{past.map(renderEntry)}</ul>
        </>
      )}
      {entries.length === 0 && (
        <p className="mt-6 text-sm text-neutral-400">Noch keine Einsätze geplant. Lege oben deinen nächsten an.</p>
      )}
    </section>
  );
}
