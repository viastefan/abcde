"use client";

import { useEffect, useState } from "react";
import Logo from "./Logo";
import Iris from "./Iris";

/**
 * Lade-Screen (Logo-Behandlung, Stefan 11. Dez. 2026): NUR das Zeichen,
 * sonst nichts — kein Name, kein Schriftzug, kein Text. Das Zeichen
 * baut sich schnell auf (die zwei Band-Teile fahren in ~0,65 s ein)
 * und steht dabei dezent/blass (dezente Toenung der Logo-Komponente),
 * nicht satt schwarz. Bildschirm minimal auf Papier-Weiss, kurze
 * Haltezeit (~1,15 s), Tipp ueberspringt. Laeuft einmal pro
 * Browser-Sitzung (sessionStorage).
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
      <div className="flex flex-col items-center">
        <Logo size={112} variant="subtle" animated />
        {/* Ladezustand = IRIS (denkt nach) unter der Wortmarke. */}
        <div className="mt-5">
          <Iris state="thinking" tone="blau" size={52} />
        </div>
      </div>
    </div>
  );
}
