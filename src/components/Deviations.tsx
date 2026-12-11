"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Plan-Ist-Abgleich (Bündel 8): kompakte Abweichungs-Ansicht für den
 * Admin — je Einsatz Soll (Plan) gegen Ist (Stempel) mit Ampel-Punkt
 * aus dem Farb-System (Grün ok/läuft, Amber Abweichung, Rot fehlt).
 * Textarm: Name, Einsatz, Zeit-Differenz als Chip.
 */

type Row = {
  email: string;
  name: string;
  title: string;
  plannedStart?: string;
  plannedEnd?: string;
  actualStart?: string;
  actualEnd?: string;
  plannedMinutes: number;
  actualMinutes: number;
  flags: string[];
  tone: "ok" | "warn" | "danger" | "live" | "neutral";
};

const TONE_DOT: Record<Row["tone"], string> = {
  ok: "bg-live",
  live: "animate-pulse bg-live",
  warn: "bg-pause",
  danger: "bg-danger",
  neutral: "bg-line",
};

function dateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}
function dur(min: number): string {
  const sign = min > 0 ? "+" : min < 0 ? "−" : "";
  const abs = Math.abs(min);
  return `${sign}${Math.floor(abs / 60) > 0 ? `${Math.floor(abs / 60)} Std. ` : ""}${abs % 60} Min.`;
}

function chips(r: Row): string[] {
  const out: string[] = [];
  if (r.flags.includes("missing")) out.push("Fehlt");
  if (r.flags.includes("extra")) out.push("Ohne Plan");
  if (r.plannedMinutes > 0 && r.actualMinutes > 0) {
    const d = r.actualMinutes - r.plannedMinutes;
    if (Math.abs(d) > 10) out.push(dur(d));
  }
  if (r.flags.includes("earlyLeave")) out.push("Früher gegangen");
  if (r.flags.includes("late")) out.push("Spät begonnen");
  return out;
}

export default function Deviations() {
  const [date, setDate] = useState(() => dateStr(new Date()));
  const [rows, setRows] = useState<Row[] | null>(null);

  const load = useCallback(async (d: string) => {
    const res = await fetch(`/api/admin/deviations?date=${d}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setRows((await res.json()).rows || []);
    else setRows([]);
  }, []);

  useEffect(() => {
    void load(date);
    const refresh = () => void load(date);
    window.addEventListener("schifta:assignments-changed", refresh);
    return () => window.removeEventListener("schifta:assignments-changed", refresh);
  }, [date, load]);

  function shift(delta: number) {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() + delta);
    setDate(dateStr(d));
  }

  const visible = (rows || []).filter((r) => r.tone !== "neutral" || r.flags.includes("extra"));
  const isToday = date === dateStr(new Date());

  return (
    <div className="mt-10">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-section font-bold tracking-tight">Plan · Ist</h4>
        <span className="flex items-center gap-1">
          <button onClick={() => shift(-1)} aria-label="Voriger Tag" className="flex h-8 w-8 items-center justify-center rounded-full ring-1 ring-line transition hover:bg-fill">
            ‹
          </button>
          <span className="min-w-24 text-center text-[13px] font-semibold text-soft">
            {isToday
              ? "Heute"
              : new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })}
          </span>
          <button onClick={() => shift(1)} aria-label="Nächster Tag" className="flex h-8 w-8 items-center justify-center rounded-full ring-1 ring-line transition hover:bg-fill">
            ›
          </button>
        </span>
      </div>
      {rows === null ? (
        <p className="mt-3 text-sm text-faint">Einen Moment …</p>
      ) : visible.length === 0 ? (
        <p className="mt-3 text-sm text-faint">Keine Einsätze.</p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {visible.map((r, i) => (
            <li key={`${r.email}-${r.title}-${i}`} className="flex items-center gap-3 border-b border-fill py-3">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONE_DOT[r.tone]}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold tracking-tight">
                  {r.name} · {r.title}
                </p>
                <p className="truncate text-[13px] text-soft">
                  {r.plannedStart
                    ? `Plan ${r.plannedStart}${r.plannedEnd ? `–${r.plannedEnd}` : ""} Uhr`
                    : "Kein Plan"}
                  {r.actualStart
                    ? ` · Ist ${timeLabel(r.actualStart)}${r.actualEnd ? `–${timeLabel(r.actualEnd)}` : ""} Uhr`
                    : ""}
                </p>
              </div>
              <span className="flex shrink-0 flex-wrap justify-end gap-1">
                {chips(r).map((c) => (
                  <span
                    key={c}
                    className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                      c === "Fehlt"
                        ? "bg-danger/10 text-danger"
                        : "bg-pause/10 text-pause"
                    }`}
                  >
                    {c}
                  </span>
                ))}
                {r.tone === "ok" && <span className="rounded-full bg-live/10 px-2.5 py-1 text-[12px] font-semibold text-live">OK</span>}
                {r.tone === "live" && <span className="rounded-full bg-live/10 px-2.5 py-1 text-[12px] font-semibold text-live">Läuft</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
