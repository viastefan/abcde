"use client";

import { useEffect, useState } from "react";
import ShaderLogo from "./ShaderLogo";

/**
 * Start der App (Stefan, 15.12.2026): durch das S läuft das flüssige Licht (27.12.2026, 15:34: „mach das wieder rein").
 * Rund eine Sekunde, damit man es auch sieht; ein Klick überspringt, einmal je Sitzung.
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
    const hold = reduced ? 60 : 1050;
    const t1 = window.setTimeout(() => setPhase("leave"), hold);
    const t2 = window.setTimeout(() => {
      setPhase("hidden");
      document.documentElement.classList.remove("is-welcome");
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {
        /* ohne Storage läuft der Splash einfach bei jedem Start */
      }
    }, hold + 260);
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
    }, 60);
  };

  return (
    <div
      role="presentation"
      onClick={dismiss}
      className={`welcome-splash fixed inset-0 z-[100] items-center justify-center transition-opacity duration-[260ms] ${
        phase === "leave" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{ background: "var(--color-paper)" }}
    >
      <div className={`relative flex items-center ${phase === "leave" ? "splash-out" : "splash-in"}`}>
        <ShaderLogo size={96} />
      </div>
      {/* Ganz unten klein in Grau, wie beim Start der iPhone-App (Stefan, 17.12.2026, 13:32 Uhr). */}
      <span
        aria-hidden
        className="pointer-events-none absolute left-0 right-0 text-center welcome-name text-[10px] font-bold uppercase tracking-[0.3em]"
        style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 40px)" }}
      >
        Stundello
      </span>
    </div>
  );
}
