"use client";

import { useRef, useState } from "react";

const CLIPS = [
  { id: 1, title: "Start & Standort", sub: "Schicht starten, Pause, Feierabend" },
  { id: 2, title: "Aufgaben & Rundgang", sub: "Bereiche abhaken, Foto-Bericht" },
  { id: 3, title: "Berichte & Team", sub: "Stundenzettel, Chat, Überblick" },
];

/**
 * Mini-Video-Container (Stefan, 13:45 Uhr): 3 kurze Clips aus
 * echten App-Screens. Desktop: Der Container fährt an Ort und
 * Stelle groß aus. Mobil: Tipp öffnet den nativen Vollbild-Player.
 * Lazy: Videos laden erst beim ersten Tipp.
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
      <div
        className={`overflow-hidden rounded-card bg-ink text-paper transition-all duration-500 ${
          active ? "p-4 sm:p-6" : "p-4 sm:p-5"
        }`}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h3 className="text-[19px] font-bold tracking-tight">Schifta in 16 Sekunden</h3>
          <span className="text-[13px] font-medium text-paper/60">Echte App-Screens · stumm</span>
        </div>
        <div className={`grid gap-4 ${active ? "mt-4 lg:grid-cols-[1fr_240px]" : "mt-4"}`}>
          {active !== null && (
            <div className="mx-auto w-full max-w-[300px] lg:max-w-[340px]">
              <video
                ref={videoRef}
                className="aspect-[9/16] w-full rounded-[22px] bg-black object-cover"
                muted
                loop
                playsInline
                controls
                preload="none"
              />
              <p className="mt-2.5 text-center text-[13.5px] font-semibold text-paper/80">
                {CLIPS[active - 1].title} — {CLIPS[active - 1].sub}
              </p>
            </div>
          )}
          <div className={`grid gap-3 ${active ? "grid-cols-3 lg:grid-cols-1" : "grid-cols-3"}`}>
            {CLIPS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => play(c.id)}
                className={`group relative overflow-hidden rounded-2xl text-left ring-2 transition ${
                  active === c.id ? "ring-primary" : "ring-transparent hover:ring-paper/40"
                }`}
                aria-label={`Video abspielen: ${c.title}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/media/clips/poster-${c.id}.jpg`}
                  alt={`Vorschaubild: ${c.title}`}
                  loading="lazy"
                  className="aspect-[9/12] w-full object-cover transition duration-300 group-hover:scale-[1.04] lg:aspect-[16/8]"
                />
                <span className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-black/55 p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-ink">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                      <path d="M8 5.5v13l11-6.5z" />
                    </svg>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-bold leading-tight">{c.title}</span>
                    <span className="hidden truncate text-[12px] font-medium text-white/70 sm:block">{c.sub}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
