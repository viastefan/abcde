"use client";

import { useEffect, useState } from "react";
import Iris from "./Iris";

/**
 * Start der App (Stefan, 15.12.2026): die Logo-Kugel dreht sich (16.12.2026, vorher der Schriftzug). Rund 0,6 s, Tipp überspringt, einmal je Sitzung.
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
    const hold = reduced ? 250 : 1150;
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
    }, 200);
  };

  return (
    <div
      role="presentation"
      onClick={dismiss}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-paper transition-opacity duration-[400ms] ${
        phase === "leave" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className={`relative flex flex-col items-center ${phase === "leave" ? "splash-out" : "splash-in"}`}>
        <Iris size={148} state="thinking" />
      </div>
    </div>
  );
}
