"use client";

import { useEffect, useState } from "react";
import Iris, { type IrisState } from "./Iris";

/**
 * Stundello Iris für die Website (Stefan, 13.12.2026: „die Punkte, wir
 * nennen es Stundello Iris, überall animieren"). Sie steht nie still:
 * sie wechselt ruhig zwischen ihren Zuständen und schreibt ab und zu
 * ein Wort. Jede Stelle bekommt über `seed` einen eigenen Takt, damit
 * zwei Iris auf einer Seite nie gleichzeitig dasselbe tun.
 * Bei „Bewegung reduzieren" bleibt sie im ruhigen Grundzustand.
 */
const CYCLE: IrisState[] = ["idle", "thinking", "analyzing", "generating", "speaking", "reasoning"];

export default function SiteIris({
  size = 64,
  words = [],
  seed = 0,
  className = "",
}: {
  size?: number;
  /** Wörter (≤ 6 Zeichen), die sie zwischendurch schreibt. */
  words?: string[];
  seed?: number;
  className?: string;
}) {
  const [state, setState] = useState<IrisState>("idle");
  const [spell, setSpell] = useState<string | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let alive = true;
    let step = seed % CYCLE.length;
    let wordIx = seed % Math.max(1, words.length);
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(() => alive && fn(), ms));
    const tick = () => {
      step += 1;
      // Jede dritte Runde ein Wort, sonst der nächste Zustand.
      if (words.length && step % 3 === 0) {
        setState("generating");
        setSpell(words[wordIx++ % words.length]);
        later(() => {
          setSpell(null);
          later(tick, 1600);
        }, 2900);
        return;
      }
      setState(CYCLE[step % CYCLE.length]);
      later(tick, 3200 + ((seed * 377) % 900));
    };
    later(tick, 900 + ((seed * 211) % 1200));
    return () => {
      alive = false;
      timers.forEach((t) => window.clearTimeout(t));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  return (
    <span className={`inline-grid place-items-center ${className}`} aria-hidden>
      <Iris state={state} tone="grau" size={size} spell={spell} />
    </span>
  );
}
