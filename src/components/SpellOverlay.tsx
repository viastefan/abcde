"use client";

import { useEffect, useState } from "react";
import Iris from "./Iris";

/**
 * Motivations-Overlay (Stefan, 23:00 Uhr): Beim SCHICHTSTART bekommt
 * der Mitarbeiter einen motivierenden Satz WIE EINEN GLÜCKSKEKS —
 * eingeblendet mit den Iris-Punkten. Ausgelöst per window-Event
 * „schifta:motivation" (detail = Satz aus lib/motivation).
 * Der HINTERGRUND passt sich ans Theme an (hell/dunkel, leicht
 * geblurred), die Iris bleibt KLEIN, der Satz steht ruhig darunter.
 * Nach ~3,4 s blendet alles weich aus.
 */
export default function SpellOverlay() {
  const [satz, setSatz] = useState<string | null>(null);
  const [gone, setGone] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    const on = (e: Event) => {
      const s = (e as CustomEvent<string>).detail;
      if (!s) return;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      setFading(false);
      setGone(false);
      setSatz(s);
      t1 = window.setTimeout(() => setFading(true), 2900);
      t2 = window.setTimeout(() => {
        setGone(true);
        setSatz(null);
      }, 3500);
    };
    window.addEventListener("schifta:motivation", on);
    return () => {
      window.removeEventListener("schifta:motivation", on);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (gone || !satz) return null;
  return (
    <div
      className={`pointer-events-none fixed inset-0 z-[90] grid place-items-center bg-paper/80 backdrop-blur-xl transition-opacity duration-500 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="animate-rise flex w-full max-w-[340px] flex-col items-center px-6 text-center">
        <Iris state="generating" tone="grau" size={52} />
        <p className="mt-6 text-balance text-[24px] font-bold leading-[1.2] tracking-[-0.02em] text-ink">{satz}</p>
        <p className="mt-3 text-[15px] font-semibold text-soft">Gute Schicht.</p>
      </div>
    </div>
  );
}
