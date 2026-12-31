"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const SECTORS = [
  {
    id: "reinigung",
    label: "Reinigung",
    title: "Putzpläne, die sich von selbst füllen.",
    text: "Objekte, Bereiche, Rundgänge mit Foto — dein Team weiß ohne Rückfrage, was wo zu tun ist.",
    img: "/photos/team-einsatz-fenster.jpg",
    alt: "Putzfee bei der Fensterreinigung",
  },
  {
    id: "praxis",
    label: "Praxis & Büro",
    title: "Empfang, Wartezimmer, Behandlungsräume.",
    text: "Jeder Bereich als Tag mit Icon, jede Aufgabe mit kurzer Erklärung — auch für Vertretungen klar.",
    img: "/photos/team-buero.jpg",
    alt: "Team in einem hellen Büro",
  },
  {
    id: "handwerk",
    label: "Handwerk",
    title: "Einsätze draußen, Zeiten im Griff.",
    text: "Schicht am Einsatzort starten, Fahrten und Pausen sauber getrennt — der Stundenzettel entsteht von selbst.",
    img: "/photos/handwerk-elektro.jpg",
    alt: "Elektriker bei der Arbeit",
  },
  {
    id: "bau",
    label: "Bau",
    title: "Crews wechseln. Der Überblick bleibt.",
    text: "Wer ist heute wo im Einsatz? Live auf einen Blick — Abwesenheiten und Vertretungen inklusive.",
    img: "/photos/bau-team.jpg",
    alt: "Bau-Team bespricht den Einsatz",
  },
];

/**
 * Einsatzbereiche (Stefan, 15:09 Uhr, claude.com-Muster): links der
 * dynamische Text, rechts der gestapelte Karten-Wechsler. Wechsel per
 * Klick und automatisch im ruhigen Takt; Karten wechseln hart (kein
 * Geister-Überlagern), nur die aktive Karte trägt Text.
 */
export default function SectorSwitcher() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    timer.current = window.setInterval(() => setActive((a) => (a + 1) % SECTORS.length), 5200);
    return () => { if (timer.current) window.clearInterval(timer.current); };
  }, [paused]);

  const s = SECTORS[active];
  return (
    <div
      className="grid items-center gap-10 lg:grid-cols-2"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Einsatzbereiche">
          {SECTORS.map((x, i) => (
            <button
              key={x.id}
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={`inline-flex h-9 items-center rounded-[10px] px-3.5 text-[15px] font-semibold transition ${
                i === active ? "bg-[#4b9bf0] text-white" : "bg-white text-ink shadow-[0_0_0_1px_rgb(22_48_84_/_.06)] hover:bg-[#eaf3fe] dark:bg-white/10 dark:shadow-none dark:hover:bg-white/15"
              }`}
            >
              {x.label}
            </button>
          ))}
        </div>
        <div key={s.id} className="mt-8">
          <h3 className="max-w-md text-3xl font-bold leading-[1.08] tracking-tight sm:text-4xl">{s.title}</h3>
          <p className="mt-3 max-w-md text-[16px] leading-[1.55] text-soft">{s.text}</p>
        </div>
        <div className="mt-8 flex gap-1.5" aria-hidden>
          {SECTORS.map((x, i) => (
            <span key={x.id} className={`h-1.5 rounded-full transition-all duration-500 ${i === active ? "w-9 bg-primary" : "w-3.5 bg-line"}`} />
          ))}
        </div>
      </div>
      <div className="relative mx-auto aspect-[4/3] w-full max-w-[560px]" aria-hidden>
        {SECTORS.map((x, i) => {
          const rel = (i - active + SECTORS.length) % SECTORS.length;
          const isFront = rel === 0;
          return (
            <figure
              key={x.id}
              className="absolute inset-0 overflow-hidden rounded-card shadow-card transition-all duration-500 ease-out"
              style={{
                transform: `translate(${rel * 14}px, ${rel * 12}px) scale(${1 - rel * 0.035})`,
                opacity: rel > 2 ? 0 : 1 - rel * 0.22,
                zIndex: 10 - rel,
                visibility: rel > 2 ? "hidden" : "visible",
              }}
            >
              <Image src={x.img} alt={isFront ? x.alt : ""} width={1120} height={840} className="h-full w-full object-cover" />
              {isFront && (
                <figcaption className="absolute bottom-4 left-4 rounded-[9px] bg-white px-3 py-1.5 text-[14px] font-semibold text-[#141414]">
                  {x.label}
                </figcaption>
              )}
            </figure>
          );
        })}
      </div>
    </div>
  );
}
