"use client";

import { useEffect, useState } from "react";
import Iris from "./Iris";

/**
 * Das Zeichen oben links (Stefan, 16.12.2026): Die Punkte formen von Zeit zu Zeit
 * Putzzeug — Wischmopp, Lappen, Besen, Sprühflasche — und werden wieder zur Kugel.
 * Seit 16.12.2026, 22:54: nur noch ganz selten (etwa alle anderthalb Minuten) und einfarbig.
 * Bei „Bewegung reduzieren" bleibt es die ruhige Kugel.
 */
const FORMEN = ["icon:mop", "icon:cloth", "icon:broom", "icon:spray"];

export default function NavIris() {
  const [spell, setSpell] = useState<string | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let alive = true;
    let n = 0;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(() => alive && fn(), ms));
    const los = () => {
      setSpell(FORMEN[n++ % FORMEN.length]);
      later(() => {
        setSpell(null);
        later(los, 80000 + (n % 3) * 15000);
      }, 3300);
    };
    later(los, 30000);
    return () => {
      alive = false;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  return <Iris size={31} tone="grau" mono spell={spell} />;
}
