"use client";

import { useCallback, useEffect, useState } from "react";
import type { Availability } from "@/lib/types";

const inputCls =
  "rounded-xl bg-white px-3 py-2 text-[15px] outline-none ring-1 ring-line focus:ring-2 focus:ring-ink/70";

const DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
type Mode = "none" | "window" | "off";
type Row = { mode: Mode; from: string; to: string };

/** Wochen-Verfügbarkeit: Admins planen damit und warnen bei Konflikten. */
export default function AvailabilityView() {
  const [rows, setRows] = useState<Row[]>(DAYS.map(() => ({ mode: "none" as Mode, from: "08:00", to: "16:00" })));
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/availability", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    const weekly: Availability["weekly"] = data.availability?.weekly || {};
    setRows(
      DAYS.map((_, day) => {
        const slot = weekly[day];
        if (slot === "off") return { mode: "off" as Mode, from: "08:00", to: "16:00" };
        if (slot) return { mode: "window" as Mode, from: slot.from, to: slot.to };
        return { mode: "none" as Mode, from: "08:00", to: "16:00" };
      }),
    );
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setBusy(true);
    setHint("");
    const weekly: Record<number, { from: string; to: string } | "off"> = {};
    rows.forEach((row, day) => {
      if (row.mode === "off") weekly[day] = "off";
      else if (row.mode === "window") weekly[day] = { from: row.from, to: row.to };
    });
    const res = await fetch("/api/availability", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weekly }),
    }).catch(() => null);
    setBusy(false);
    setHint(res?.ok ? "Gespeichert — dein Admin sieht deine Zeiten bei der Planung." : "Das hat nicht geklappt.");
  }

  if (!loaded) return null;

  return (
    <div className="mt-14">
      <h2 className="text-section font-bold tracking-tight">Meine Verfügbarkeit</h2>
      <div className="mt-4 rounded-card bg-white p-5 ring-1 ring-line">
        <ul className="flex flex-col">
          {DAYS.map((day, i) => (
            <li key={day} className="flex flex-wrap items-center gap-2 border-b border-divider py-3 last:border-0">
              <span className="w-28 shrink-0 text-[15px] font-semibold">{day}</span>
              <div className="flex gap-1.5">
                {(
                  [
                    { mode: "none" as Mode, label: "Offen" },
                    { mode: "window" as Mode, label: "Zeitfenster" },
                    { mode: "off" as Mode, label: "Nicht verfügbar" },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, mode: opt.mode } : r)))}
                    className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition ${
                      rows[i].mode === opt.mode ? "bg-ink text-white" : "bg-fill text-soft hover:text-ink"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {rows[i].mode === "window" && (
                <span className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={rows[i].from}
                    onChange={(e) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, from: e.target.value } : r)))}
                    className={inputCls}
                    aria-label={`${day} von`}
                  />
                  <span className="text-faint">–</span>
                  <input
                    type="time"
                    value={rows[i].to}
                    onChange={(e) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, to: e.target.value } : r)))}
                    className={inputCls}
                    aria-label={`${day} bis`}
                  />
                </span>
              )}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="mt-4 rounded-full bg-ink px-6 py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
        >
          Verfügbarkeit speichern
        </button>
        {hint && <p className="mt-3 text-[13px] text-soft">{hint}</p>}
      </div>
    </div>
  );
}
