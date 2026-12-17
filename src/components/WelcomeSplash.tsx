"use client";

import { useEffect, useState } from "react";

/**
 * Start der App (Stefan, 15.12.2026): das Glas-S (17.12.2026, vorher die Iris). Rund 0,6 s, Tipp überspringt, einmal je Sitzung.
 */
const KEY = "schifta:welcomed";

export default function WelcomeSplash() {
  // Steht schon im ersten Bild da: das Skript in layout.tsx setzt `is-welcome`, bevor etwas
  // gezeichnet wird. Sonst blitzt kurz die App auf, bevor das S kommt.
  const [phase, setPhase] = useState<"hidden" | "show" | "leave">("show");

  useEffect(() => {
    if (!document.documentElement.classList.contains("is-welcome")) {
      setPhase("hidden");
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hold = reduced ? 250 : 1400;
    const t1 = window.setTimeout(() => setPhase("leave"), hold);
    const t2 = window.setTimeout(() => {
      setPhase("hidden");
      document.documentElement.classList.remove("is-welcome");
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
      document.documentElement.classList.remove("is-welcome");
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
      className={`welcome-splash fixed inset-0 z-[100] items-center justify-center transition-opacity duration-[400ms] ${
        phase === "leave" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{ background: "var(--st-dark, #05003f)" }}
    >
      <div className={`relative flex items-center ${phase === "leave" ? "splash-out" : "splash-in"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/stundello-s-weiss.svg" alt="" width={74} height={92} draggable={false} />
      </div>
      {/* Ganz unten klein in Grau, wie beim Start der iPhone-App (Stefan, 17.12.2026, 13:32 Uhr). */}
      <span
        aria-hidden
        className="pointer-events-none absolute left-0 right-0 text-center text-[11px] font-bold uppercase tracking-[0.3em]"
        style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 40px)", color: "rgb(201 203 218 / .8)" }}
      >
        Stundello
      </span>
    </div>
  );
}
