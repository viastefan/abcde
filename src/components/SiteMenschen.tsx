"use client";

import Link from "next/link";
import { useState } from "react";
import TeamKugel from "./TeamKugel";

/**
 * Menschen-Kugel wieder auf der Startseite (Stefan, 14.12.2026 — „fehlt
 * auf der Website, der von Muse gebaute, siehe Screen"): Überschrift
 * zweistufig wie im Vorbild (Satz in Tinte, zweiter Satz leiser), darunter
 * Muses Porträt-Kugel (TeamKugel, Symbolbilder, Nachweis in
 * public/kugel/CREDITS.md) und ein Umschalter für die zwei Wege hinein:
 * als Firma oder als Mitarbeiter. Ein Satz und ein Link je Weg.
 */
const WEGE = {
  firma: {
    label: "Als Firma",
    text: "Lege deine Firma an, lade dein Team ein und plane die erste Woche. Kostenlos, ohne Karte.",
    cta: "Firma kostenlos anlegen",
    href: "/register",
  },
  team: {
    label: "Als Mitarbeiter",
    text: "Deine Firma hat dir einen Code geschickt? Konto anlegen, Code eingeben, fertig. Dein Plan steht sofort in der App.",
    cta: "Mit Code beitreten",
    href: "/register",
  },
} as const;

export default function SiteMenschen() {
  const [weg, setWeg] = useState<keyof typeof WEGE>("firma");
  const w = WEGE[weg];
  return (
    <section className="py-20 sm:py-32">
      <h2 className="max-w-3xl">
        Menschen, die mit Schifta arbeiten.
        <span className="block text-soft">Werde Teil davon.</span>
      </h2>
      <p className="mt-3 text-[14px] font-medium text-soft">Symbolbilder</p>

      <div className="mt-8 sm:mt-12">
        <TeamKugel />
      </div>

      <div className="mx-auto mt-10 max-w-xl">
        <div className="site-seg grid grid-cols-2 rounded-full p-1.5" role="tablist" aria-label="Wie du einsteigst">
          {(Object.keys(WEGE) as (keyof typeof WEGE)[]).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={weg === k}
              onClick={() => setWeg(k)}
              className={`rounded-full py-3 text-[17px] font-semibold transition ${weg === k ? "bg-ink text-paper" : "text-ink hover:opacity-70"}`}
            >
              {WEGE[k].label}
            </button>
          ))}
        </div>
        <p className="mt-5 text-center text-soft" role="tabpanel">
          {w.text}
        </p>
        <p className="mt-3 text-center">
          <Link href={w.href} className="site-link text-[18px] font-bold">
            {w.cta} →
          </Link>
        </p>
      </div>
    </section>
  );
}
