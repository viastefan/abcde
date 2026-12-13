"use client";

import { useEffect, useState } from "react";
import { breakMsTotal, formatDuration, type Shift } from "@/lib/types";
import { serverNow } from "@/lib/servertime";
import InfoChip, { ChipIcon } from "./InfoChip";
import TickDigits from "./TickDigits";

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
 * die bisherige Arbeitszeit steht dann als Zeile über den Chips.
 */
export default function LiveShiftTimer({ shift }: { shift: Shift }) {
  // „Jetzt" kommt aus der SERVER-Uhr (lib/servertime): Die Zeitstempel
  // der Schicht setzt der Server — rechnete der Timer mit der rohen
  // Geräte-Uhr, verfälschte jede falsch gestellte Handy-Uhr die
  // angezeigte Dauer. Gezählt wird nie inkrementell, sondern bei
  // jedem Render frisch aus den Zeitstempeln (Start/Pausen) — Reload,
  // App-Wechsel und Hintergrund-Drosselung des 1-s-Takts können so
  // nichts verfälschen; bei Rückkehr in die App stellt der Sichtbar-
  // Listener die Anzeige sofort wieder auf den echten Stand.
  const [now, setNow] = useState(() => serverNow());

  useEffect(() => {
    const update = () => setNow(serverNow());
    const t = setInterval(update, 1000);
    const onVis = () => {
      if (document.visibilityState === "visible") update();
    };
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const paused = shift.status === "paused";
  const breaks = breakMsTotal(shift, now);
  const net = Math.max(0, now - new Date(shift.startAt).getTime() - breaks);
  const openBreak = paused ? [...(shift.breaks || [])].reverse().find((b) => !b.endAt) : undefined;
  // Läuft die Pause, zählt die GROSSE Zahl die aktuelle Pause; die
  // Arbeitszeit steht als Zeile darunter. Fehlt zur pausierten Schicht
  // ausnahmsweise die offene Pause (Alt-Daten), wird NICHT die Summe
  // aller Pausen als „aktuelle Pause" gezeigt, sondern die Arbeitszeit.
  const pauseMs = openBreak ? Math.max(0, now - new Date(openBreak.startAt).getTime()) : net;
  const big = paused ? pauseMs : net;

  return (
    <span className="mt-2 block">
      {/* Schrift wie der Header (Stefan, 12.12.2026, 19:26 Uhr):
          Display-Schrift (Manrope) + ExtraBold wie die Kopfzeile,
          Laufweite DEUTLICH enger als bisher, tabellarische Ziffern,
          damit die Sekunden ruhig stehen und nichts springt. */}
      <TickDigits value={formatHMS(big)} className="block font-display text-[52px] font-extrabold leading-none tracking-[-0.05em]" />
      {/* Beginn als KLAR BESCHRIFTETES Element (Stefan, 12.12.2026,
          13:13 Uhr): Statt der losen grauen „seit …"-Zeile steht der
          Schicht-Beginn jetzt als Chip-Pille „Beginn 23:56 Uhr" —
          sofort als Startzeit erkennbar. Pausen bekommen denselben
          Chip-Stil, die bisherige Arbeitszeit (Pause) eine ruhige
          Textzeile darüber. */}
      {/* Chips statt grauer Nebenzeilen (Team-Paket, 13.12.2026):
          dieselbe Chip-Sprache wie die Aufgaben-Detailseite — Beginn
          grün mit Play-Zeichen, Pause violett, bisherige Arbeitszeit
          bei laufender Pause neutral. */}
      <span className="mt-3 flex flex-wrap items-center gap-1.5">
        {paused ? (
          <InfoChip tone="pause" icon={ChipIcon.pause}>
            Pause seit {timeLabel(openBreak?.startAt ?? shift.startAt)} Uhr
          </InfoChip>
        ) : (
          <InfoChip tone="live" icon={ChipIcon.play}>
            Beginn {timeLabel(shift.startAt)} Uhr
          </InfoChip>
        )}
        {paused && (
          <InfoChip tone="neutral" icon={ChipIcon.clock}>
            Gearbeitet {formatDuration(net)}
          </InfoChip>
        )}
        {!paused && breaks > 0 && (
          <InfoChip tone="pause" icon={ChipIcon.coffee}>
            Pausen {formatDuration(breaks)}
          </InfoChip>
        )}
      </span>
    </span>
  );
}
