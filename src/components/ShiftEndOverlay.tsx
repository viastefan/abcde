"use client";

import { useEffect, useState } from "react";
import Iris from "./Iris";

/**
 * Schichtende-Pop-up (Stefan, 12.12.2026, 11:17 + 11:20 Uhr): Bei
 * JEDEM Schichtende erscheint „Endlich geschafft!" mit einem immer
 * anderen Abschluss-Satz (lib/schichtende, Shuffle-Bag), der Iris-
 * Punkt-Animation UND der Vertrauens-Animation: Ein Siegel zeichnet
 * sich (Ring + Haken) und macht sichtbar, dass die Daten ab jetzt
 * FÄLSCHUNGSSICHER im Protokoll gesichert sind — Seriösität im
 * Moment des Abschlusses. Ausgelöst per window-Event
 * „schifta:schichtende" (detail: { satz, offline? }). Tipp blendet
 * sofort aus, sonst weich nach ~5,5 s.
 */
export default function ShiftEndOverlay() {
  const [data, setData] = useState<{ satz: string; offline?: boolean } | null>(null);
  const [gone, setGone] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ satz: string; offline?: boolean }>).detail;
      if (!d?.satz) return;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      setFading(false);
      setGone(false);
      setData(d);
      t1 = window.setTimeout(() => setFading(true), 5000);
      t2 = window.setTimeout(() => {
        setGone(true);
        setData(null);
      }, 5600);
    };
    window.addEventListener("schifta:schichtende", on);
    return () => {
      window.removeEventListener("schifta:schichtende", on);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (gone || !data) return null;
  return (
    <div
      className={`fixed inset-0 z-[92] grid place-items-center bg-paper/85 backdrop-blur-[6px] transition-opacity duration-500 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
      role="status"
      aria-live="polite"
      onClick={() => {
        setFading(true);
        window.setTimeout(() => {
          setGone(true);
          setData(null);
        }, 350);
      }}
    >
      <div className="animate-rise flex max-w-xs flex-col items-center px-6 text-center">
        <Iris state="generating" tone="grau" size={72} />
        <p className="mt-5 text-[24px] font-extrabold leading-[1.1] tracking-tight text-ink">Endlich geschafft!</p>
        <p className="mt-2 text-[16px] font-semibold leading-snug text-soft">{data.satz}</p>
        {/* Vertrauens-Siegel: Ring + Haken zeichnen sich, darunter die
            Sicherungs-Zeile — der Protokoll-Moment wird SICHTBAR. */}
        <div className="mt-6 flex flex-col items-center">
          <span className="seal-pop block" aria-hidden>
            <svg width="54" height="54" viewBox="0 0 54 54" fill="none">
              <circle cx="27" cy="27" r="24" stroke="var(--color-live, #2e7d46)" strokeWidth="2.6" className="seal-ring" />
              <path d="M17 28.5 24 35l13-14" stroke="var(--color-live, #2e7d46)" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" className="seal-check" />
            </svg>
          </span>
          <p className="mt-3 text-[13.5px] font-bold tracking-tight text-ink">Fälschungssicher gesichert</p>
          <p className="mt-0.5 max-w-[240px] text-[12.5px] font-medium leading-snug text-soft">
            {data.offline
              ? "Deine Zeiten werden beim nächsten Sync unveränderbar im Protokoll verankert."
              : "Deine Zeiten sind unveränderbar im Protokoll verankert — jede spätere Änderung bliebe sichtbar."}
          </p>
        </div>
      </div>
    </div>
  );
}
