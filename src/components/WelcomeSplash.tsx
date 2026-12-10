"use client";

import { useEffect, useState } from "react";
import { BRAND } from "@/lib/brand";
import Logo from "./Logo";

/**
 * Minimaler Welcome-Screen (Design-Masterplan, @uiadrian „6 UI screens
 * every mobile app should have", Screen 02): NUR Logo + Name + Slogan,
 * zentriert auf Weiß, 1–3 Sekunden — dann Übergang in die App. Läuft
 * einmal pro Browser-Sitzung (sessionStorage), Tipp überspringt ihn.
 * Kein Inhalt, keine Buttons, keine Ablenkung: ein Gedanke pro Screen.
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
    const hold = reduced ? 900 : 1800;
    const t1 = window.setTimeout(() => setPhase("leave"), hold);
    const t2 = window.setTimeout(() => {
      setPhase("hidden");
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {
        /* ohne Storage läuft der Splash einfach bei jedem Start */
      }
    }, hold + 450);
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
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-paper px-8 transition-opacity duration-500 ${
        phase === "leave" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="splash-in flex flex-col items-center">
        <Logo size={104} />
        <p className="mt-7 text-[34px] font-bold leading-[1.05] tracking-tight">{BRAND.name}</p>
        <p className="mt-3 text-center text-[15px] leading-[1.4] text-soft">{BRAND.tagline}</p>
      </div>
    </div>
  );
}
