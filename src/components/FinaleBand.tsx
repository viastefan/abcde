"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import KiFigur from "./KiFigur";

/**
 * Animierter Abschluss der Website (Stefan, 11.12.2026, 16:05 Uhr):
 * Statt der statischen CTA-Fläche („Dein Betrieb. Ohne Zettel." ist
 * raus) ein lebendiger Moment — die IRIS in Aktion auf dunkler Bühne,
 * schreibt in Schleife „Los", dazu eine kurze Zeile und die zwei
 * Aktionen. Kein Mikrotext, keine Textwand.
 */
export default function FinaleBand() {
  const [spell, setSpell] = useState<string | null>(null);

  useEffect(() => {
    // Spell-Schleife: Wort formt sich (Original-Timing der Iris),
    // steht kurz, löst sich wieder auf.
    let alive = true;
    let t1: ReturnType<typeof setTimeout>;
    let t2: ReturnType<typeof setTimeout>;
    const cycle = () => {
      if (!alive) return;
      setSpell("Los");
      t1 = setTimeout(() => {
        if (!alive) return;
        setSpell(null);
        t2 = setTimeout(cycle, 1500);
      }, 2700);
    };
    const start = setTimeout(cycle, 500);
    return () => {
      alive = false;
      clearTimeout(start);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  return (
    <section className="overflow-hidden rounded-[28px] bg-inkfix px-6 py-16 text-center text-paperfix sm:py-20">
      <div className="flex justify-center" aria-hidden>
        <KiFigur variante="weiss" zustand="ruhig" spell={spell} className="h-28 w-28" />
      </div>
      <h2 className="mx-auto mt-8 max-w-2xl text-4xl font-bold leading-[1.04] tracking-tight sm:text-5xl">
        Schichten starten statt Zettel sortieren.
      </h2>
      <p className="mx-auto mt-4 max-w-md text-[16px] font-medium leading-[1.5] text-paperfix/70">
        Dein Reinigungsteam ist unterwegs — Schifta hält Zeiten, Rundgänge und Berichte fest.
      </p>
      <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/register"
          className="rounded-full bg-primary px-8 py-3.5 text-[15.5px] font-semibold text-white transition hover:bg-primary/85"
        >
          Kostenlos starten
        </Link>
        <Link
          href="#demo"
          className="rounded-full bg-white/10 px-8 py-3.5 text-[15.5px] font-semibold text-paperfix transition hover:bg-white/20"
        >
          Demo ausprobieren
        </Link>
      </div>
    </section>
  );
}
