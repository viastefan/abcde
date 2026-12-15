"use client";

import { useEffect, useState } from "react";
import { WordLoader } from "./Logo";

/**
 * Start der App (Stefan, 15.12.2026): nur der kleine Schriftzug mit
 * Lichtband, kein Icon. Rund 1,3 s, Tipp überspringt, einmal je Sitzung.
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
    const hold = reduced ? 500 : 1300;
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
      <div className="splash-in relative flex flex-col items-center">
        <WordLoader size={30} />
      </div>
    </div>
  );
}
