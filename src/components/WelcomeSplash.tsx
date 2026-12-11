"use client";

import { useEffect, useState } from "react";
import { IrisMarkTon } from "./Logo";

/**
 * Lade-Screen (Stefan, 22:55 Uhr): NUR die Wortmarke „SCHIFTA" und
 * die Iris-PUNKTE ganz klein — im Hintergrund eingebettet, je nach
 * Theme-Modus dezent TON-IN-TON sichtbar, NICHT blau, nur
 * unauffällig. Kurze Haltezeit (~1,15 s), Tipp überspringt. Läuft
 * einmal pro Browser-Sitzung (sessionStorage).
 */
const KEY = "schifta:welcomed";

export default function WelcomeSplash() {
  const [phase, setPhase] = useState<"hidden" | "show" | "leave">("hidden");

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(KEY) === "1";
    } catch {
      seen = false;
    }
    if (seen) return;
    setPhase("show");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hold = reduced ? 500 : 1150;
    const t1 = window.setTimeout(() => setPhase("leave"), hold);
    const t2 = window.setTimeout(() => {
      setPhase("hidden");
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {
        /* ohne Storage läuft der Splash einfach bei jedem Start */
      }
    }, hold + 400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (phase === "hidden") return null;

  const dismiss = () => {
    setPhase("leave");
    window.setTimeout(() => {
      setPhase("hidden");
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {
        /* ignorieren */
      }
    }, 300);
  };

  return (
    <div
      role="presentation"
      onClick={dismiss}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-paper transition-opacity duration-300 ${
        phase === "leave" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="relative flex flex-col items-center">
        {/* Iris-Punkte: klein + ton-in-ton im Hintergrund (text-ink
            mit sehr feiner Deckkraft-Staffelung — im Dark Mode
            automatisch hell, nie blau). */}
        <span className="text-ink opacity-60" aria-hidden>
          <IrisMarkTon size={104} />
        </span>
        <p className="mt-4 font-display text-[26px] font-bold tracking-[-0.02em] text-ink">
          SCHIFTA
        </p>
      </div>
    </div>
  );
}
