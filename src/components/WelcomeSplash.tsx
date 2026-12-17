"use client";

import { useEffect, useState } from "react";
import StundelloS from "./StundelloS";
import Logo from "./Logo";

/**
 * Start der App (Stefan, 15.12.2026): das Stundello-Lockup (weißes S + Schriftzug) auf dem Markenverlauf (17.12.2026, vorher die Kugel). Rund 1,4 s, Klick überspringt, einmal je Sitzung.
 */
const KEY = "schifta:welcomed";

/** Markenverlauf dunkel (gleiche Farben wie --st-dark in site-head.css): tiefes Blau oben, Türkis, Pfirsich unten. */
const SPLASH_BG =
  "radial-gradient(70% 55% at 6% 100%, rgba(236,140,104,.95) 0%, rgba(236,140,104,0) 62%), radial-gradient(60% 50% at 96% 100%, rgba(238,146,110,.9) 0%, rgba(238,146,110,0) 60%), radial-gradient(70% 38% at 52% 92%, rgba(80,172,180,.85) 0%, rgba(80,172,180,0) 70%), radial-gradient(60% 40% at 12% 66%, rgba(58,98,170,.9) 0%, rgba(58,98,170,0) 70%), radial-gradient(55% 40% at 92% 58%, rgba(72,140,190,.85) 0%, rgba(72,140,190,0) 70%), radial-gradient(60% 38% at 88% 30%, rgba(40,50,160,.8) 0%, rgba(40,50,160,0) 70%), linear-gradient(180deg,#040038 0%,#06004a 20%,#0b0b68 38%,#1a2c8c 54%,#2f5aa6 68%,#5a9db0 82%,#b69f93 100%)";

export default function WelcomeSplash() {
  // Steht schon im ersten Bild da: das Skript in layout.tsx setzt `is-welcome`, bevor etwas
  // gezeichnet wird. Sonst blitzt kurz die App auf, bevor die Iris kommt.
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
      style={{ background: SPLASH_BG }}
    >
      <div className={`relative flex items-center gap-[14px] ${phase === "leave" ? "splash-out" : "splash-in"}`}>
        <StundelloS height={64} tone="weiss" />
        <Logo size={58} tone="light" />
      </div>
    </div>
  );
}
