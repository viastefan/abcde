"use client";

import { useRef, useState } from "react";

const CLIPS = [
  { id: 1, title: "Start & Standort", sub: "Schicht starten, Pause, Feierabend" },
  { id: 2, title: "Aufgaben & Rundgang", sub: "Bereiche abhaken, Foto-Bericht" },
  { id: 3, title: "Berichte & Team", sub: "Stundenzettel, Chat, Überblick" },
];

/**
 * Video-Bereich „Schifta in 16 Sekunden" (Stefan, 13:45 Uhr;
 * Feinschliff 16:14 Uhr): KEIN Container-Hintergrund — die Bühne
 * steht frei und breit auf der Seite, Videos und Vorschaubilder
 * kleiner, der Play-Button sitzt IMMER mittig auf dem Thumbnail,
 * die Beschreibungen laufen in Liquid-Glass-Containern (transluzent,
 * weiche Lichtkante, abgerundet). Bühne im 16:9-Format (Regel
 * 15:28 Uhr). Desktop: Bühne fährt an Ort und Stelle aus; mobil
 * öffnet der native Vollbild-Player. Lazy: Videos laden erst beim
 * ersten Tipp.
 */
export default function VideoClips() {
  const [active, setActive] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  function play(id: number) {
    setActive(id);
    requestAnimationFrame(() => {
      const v = videoRef.current;
      if (!v) return;
      v.src = `/media/clips/clip-${id}.mp4`;
      v.poster = `/media/clips/poster-${id}.jpg`;
      void v.play().catch(() => undefined);
      const isCoarse = window.matchMedia("(pointer: coarse)").matches;
      if (isCoarse) {
        const el = v as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
        if (typeof el.requestFullscreen === "function") void el.requestFullscreen().catch(() => undefined);
        else if (typeof el.webkitEnterFullscreen === "function") el.webkitEnterFullscreen();
      }
    });
  }

  return (
    <section aria-label="Schifta in Videos" className="py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[21px] font-bold tracking-tight">Schifta in 16 Sekunden</h3>
        <span className="text-[13px] font-semibold text-soft">Echte App-Screens · stumm</span>
      </div>

      {active !== null && (
        <div className="mx-auto mt-5 w-full max-w-3xl">
          <div className="overflow-hidden rounded-[22px] bg-inkfix shadow-card">
            <video
              ref={videoRef}
              className="aspect-video w-full object-contain"
              muted
              loop
              playsInline
              controls
              preload="none"
            />
          </div>
          <p className="mx-auto mt-3 w-fit rounded-full bg-white/55 px-4 py-1.5 text-[13.5px] font-semibold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] ring-1 ring-inkfix/10 backdrop-blur-md">
            {CLIPS[active - 1].title} — {CLIPS[active - 1].sub}
          </p>
        </div>
      )}

      <div className="mt-5 grid grid-cols-3 gap-3 sm:gap-4">
        {CLIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => play(c.id)}
            className={`group relative min-w-0 overflow-hidden rounded-[20px] text-left ring-2 transition ${
              active === c.id ? "ring-primary" : "ring-inkfix/10 hover:ring-primary/50"
            }`}
            aria-label={`Video abspielen: ${c.title}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/media/clips/poster-${c.id}.jpg`}
              alt={`Vorschaubild: ${c.title}`}
              loading="lazy"
              className="aspect-video w-full object-cover object-top"
            />
            {/* Play-Button: immer exakt mittig auf dem Thumbnail */}
            <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/70 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_6px_18px_rgba(16, 23, 22,0.25)] ring-1 ring-white/60 backdrop-blur-md transition group-hover:scale-110">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden className="ml-0.5">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
            </span>
            {/* Beschreibung als Liquid-Glass-Leiste unten im Bild */}
            <span className="absolute inset-x-2 bottom-2 rounded-2xl bg-white/55 px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] ring-1 ring-white/50 backdrop-blur-md sm:inset-x-2.5 sm:bottom-2.5">
              <span className="block truncate text-[13px] font-bold leading-tight text-ink">{c.title}</span>
              <span className="hidden truncate text-[11.5px] font-semibold text-ink/65 sm:block">{c.sub}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
