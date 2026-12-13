"use client";

import { useEffect, useState } from "react";
import SuccessSeal from "./SuccessSeal";

/**
 * Schichtende-Pop-up (Stefan, 12.12.2026, 11:17 + 11:20 Uhr): Bei
 * JEDEM Schichtende schreibt die Iris ein Erfolgswort, mit einem immer
 * anderen Abschluss-Satz (lib/schichtende, Shuffle-Bag), der Iris-
 * Punkt-Animation UND der Vertrauens-Animation: Ein Siegel zeichnet
 * sich (Ring + Haken) und macht sichtbar, dass die Daten ab jetzt
 * FÄLSCHUNGSSICHER im Protokoll gesichert sind — Seriösität im
 * Moment des Abschlusses. Seit 13.12.2026 ohne Punkt-Wort: Scheibe +
 * Haken (SuccessSeal), große Zeile, Vertrauens-Karte, Countdown. Ausgelöst per window-Event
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
  const close = () => {
    setFading(true);
    window.setTimeout(() => {
      setGone(true);
      setData(null);
    }, 350);
  };
  return (
    <div
      className={`fixed inset-0 z-[92] grid place-items-center bg-paper/80 backdrop-blur-xl transition-opacity duration-500 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
      role="status"
      aria-live="polite"
      onClick={close}
    >
      <div className="animate-rise flex w-full max-w-[340px] flex-col items-center px-6 text-center">
        <SuccessSeal size={64} />
        <p className="mt-4 text-balance text-[24px] font-bold leading-[1.2] tracking-[-0.02em] text-ink">{data.satz}</p>
        {/* Vertrauen: ruhige Karte statt Zeilen-Stapel. */}
        <div className="mt-8 flex w-full items-start gap-3.5 rounded-[22px] bg-fill px-4 py-4 text-left">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-paper text-primary" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <rect x="5" y="10.5" width="14" height="10" rx="3" stroke="currentColor" strokeWidth="2" />
              <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-bold tracking-tight text-ink">
              {data.offline ? "Wird fälschungssicher gesichert" : "Fälschungssicher gesichert"}
            </span>
            <span className="mt-0.5 block text-[14px] font-medium leading-snug text-soft">
              {data.offline
                ? "Beim nächsten Sync landen deine Zeiten unveränderbar im Protokoll."
                : "Deine Zeiten stehen unveränderbar im Protokoll. Jede spätere Änderung bliebe sichtbar."}
            </span>
          </span>
        </div>
        <span className="mt-8 block h-1 w-16 overflow-hidden rounded-full bg-fill" aria-hidden>
          <span className="seal2-timer block h-full w-full rounded-full bg-soft/50" />
        </span>
      </div>
    </div>
  );
}
