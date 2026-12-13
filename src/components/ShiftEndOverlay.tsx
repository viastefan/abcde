"use client";

import { useEffect, useState } from "react";
import Iris from "./Iris";
import { useT } from "@/lib/i18n/client";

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
  const { t } = useT();
  const [data, setData] = useState<{ satz: string; offline?: boolean; dur?: string; where?: string } | null>(null);
  const [gone, setGone] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ satz: string; offline?: boolean; dur?: string; where?: string }>).detail;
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
  // Abschluss (Stefan, 13.12.2026, 19:30 Uhr): Iris-Punkte und Haken
  // nebeneinander als Stapel — die Punkte ziehen sich zusammen, der
  // Haken zeichnet sich darüber. Darunter der Satz „fett + grau".
  return (
    <div
      className={`fixed inset-0 z-[92] grid place-items-center bg-[#0e0e0e]/40 backdrop-blur-md transition-opacity duration-500 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
      role="status"
      aria-live="polite"
      onClick={close}
    >
      <div className="se-card animate-rise">
        <span className="se-stack" aria-hidden>
          <span className="se-dots">
            <Iris state="thinking" tone="farben" size={64} />
          </span>
          <span className="se-check">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path className="se-check-path" d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
        </span>
        <p className="se-text">
          <b>{data.satz}</b>
          {data.dur && <span> {data.dur} gearbeitet{data.where ? `, ${data.where}` : ""}.</span>}
        </p>
        <p className="se-safe">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
            <rect x="5" y="10.5" width="14" height="10" rx="3" stroke="currentColor" strokeWidth="2" />
            <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          {data.offline ? t("shiftEnd.securing") : t("shiftEnd.secured")}
        </p>
        <span className="mt-6 block h-1 w-16 overflow-hidden rounded-full bg-fill" aria-hidden>
          <span className="seal2-timer block h-full w-full rounded-full bg-soft/50" />
        </span>
      </div>
    </div>
  );
}
