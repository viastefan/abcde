"use client";

import { useEffect, useState } from "react";
import Iris from "./Iris";

/**
 * Spell-Overlay: IRIS schreibt ein kurzes Wort mit ihren Punkten
 * (spell-Funktion des Originals, z. B. „Los" beim Schichtstart).
 * Ausgelöst per window-Event „schifta:spell" (detail = Wort).
 * Ablauf wie im Original getaktet: Punkte formen das Wort (~1,4 s),
 * kurze Haltezeit, dann lösen sie sich zurück zur Kugel (~0,9 s).
 */
export default function SpellOverlay() {
  const [word, setWord] = useState<string | null>(null);
  const [gone, setGone] = useState(true);

  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    const on = (e: Event) => {
      const w = (e as CustomEvent<string>).detail;
      if (!w) return;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      setGone(false);
      setWord(w);
      t1 = window.setTimeout(() => setWord(null), 2100);
      t2 = window.setTimeout(() => setGone(true), 3100);
    };
    window.addEventListener("schifta:spell", on);
    return () => {
      window.removeEventListener("schifta:spell", on);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (gone) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[90] grid place-items-center" aria-hidden>
      <div className="animate-rise">
        <Iris state="generating" tone="blau" size={190} spell={word} />
      </div>
    </div>
  );
}
