"use client";

import { useEffect, useState } from "react";
import Iris, { type IrisState } from "./Iris";

/**
 * Erfolgs-Siegel (Stefan, 13.12.2026): ersetzt das Punkt-Wort
 * („Läuft", „Fertig" …) bei Abschlüssen. Die Iris-Punkte wirbeln kurz
 * und setzen sich dann zu einem Haken zusammen (spell „icon:check"),
 * dahinter ein weicher Lichtring in der Primär-Tönung. Kein Grün.
 * Bei „Bewegung reduzieren" steht der Haken still als Linie.
 */
export default function SuccessSeal({ size = 72, className = "" }: { size?: number; className?: string }) {
  const [state, setState] = useState<IrisState>("reasoning");
  const [spell, setSpell] = useState<string | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setReduced(true);
      return;
    }
    const t1 = window.setTimeout(() => {
      setState("generating");
      setSpell("icon:check");
    }, 420);
    const t2 = window.setTimeout(() => setState("complete"), 2400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  return (
    <span className={`seal2 relative inline-grid place-items-center ${className}`} style={{ width: size * 1.5, height: size * 1.5 }} aria-hidden>
      <span className="seal2-halo absolute inset-[12%] rounded-full bg-primary" />
      <span className="seal2-glow absolute inset-[6%] rounded-full bg-primary-faint" />
      {reduced ? (
        <svg className="relative text-primary" width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none">
          <path d="M4 12.5l5 5L20 6.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <span className="relative">
          <Iris state={state} tone="blau" size={size} spell={spell} />
        </span>
      )}
    </span>
  );
}
