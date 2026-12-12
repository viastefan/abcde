"use client";

import { useEffect, useState } from "react";
import { breakMsTotal, formatDuration, type Shift } from "@/lib/types";

/** „1:04:09" — Stunden:Minuten:Sekunden, Sekunden immer zweistellig. */
function formatHMS(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

/**
 * FETTER LIVE-TIMER in der „Laufende Schicht"-Karte auf Home
 * (Stefan, 12.12.2026, 11:06 Uhr): Die laufende Zeit groß und fett,
 * jede Sekunde mitzählend — statt der statischen Minuten-Anzeige.
 *
 * Bewusst eine EIGENE Komponente mit eigenem 1-s-Takt: Nur der Timer
 * rendert neu, nicht die ganze Home (deren 30-s-Tick bleibt — ein
 * 1-s-Tick auf der gesamten Home war der frühere Performance-Fehler).
 *
 * Bedeutung der großen Zahl folgt dem Status, wie die Statuszeile
 * darüber es sagt: Läuft die Schicht, zählt die Arbeitszeit —
 * Brutto minus Pausen (Fahrzeit zählt als Arbeit mit; Bug-Fix
 * 12.12.2026, 11:38/11:48 Uhr: Die reine Netto-Zeit stand bei
 * offener Fahrt ewig auf 0:00:00, hier wie in der Uhr-Ansicht).
 * Läuft die Pause („Pause läuft"), zählt die aktuelle Pause hoch;
 * die bisherige Arbeitszeit steht dann in der Zeile darunter.
 */
export default function LiveShiftTimer({ shift }: { shift: Shift }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const paused = shift.status === "paused";
  const breaks = breakMsTotal(shift, now);
  const net = Math.max(0, now - new Date(shift.startAt).getTime() - breaks);
  const openBreak = paused ? [...(shift.breaks || [])].reverse().find((b) => !b.endAt) : undefined;
  const pauseMs = openBreak ? Math.max(0, now - new Date(openBreak.startAt).getTime()) : breaks;
  const big = paused ? pauseMs : net;

  return (
    <span className="mt-2 block">
      <span className="block text-[44px] font-extrabold leading-none tracking-tight tabular-nums">
        {formatHMS(big)}
      </span>
      <span className="mt-2 block text-[15px] tabular-nums text-soft">
        {paused ? (
          <>
            Arbeitszeit bisher {formatDuration(net)} · Schicht seit {timeLabel(shift.startAt)} Uhr
          </>
        ) : (
          <>
            seit {timeLabel(shift.startAt)} Uhr
            {breaks > 0 ? <> · Pausen {formatDuration(breaks)}</> : null}
          </>
        )}
      </span>
    </span>
  );
}
