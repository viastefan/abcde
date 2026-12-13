"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import BookCall from "./BookCall";

/**
 * Erster Container der Startseite (wie forma.si): startet eingerückt mit
 * runden Ecken und wird beim Scrollen ganz breit.
 */
export function HeroGrow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const p = Math.min(1, Math.max(0, window.scrollY / 260));
      ref.current?.style.setProperty("--hg-p", p.toFixed(3));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div
      ref={ref}
      className="bg-paper text-ink"
      style={
        {
          "--hg-p": 0,
          marginTop: "calc(12px * (1 - var(--hg-p)))",
          marginInline: "calc(10px * (1 - var(--hg-p)))",
          borderRadius: "calc(24px * (1 - var(--hg-p)))",
          overflow: "clip",
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}

/**
 * Hero (Website-Umbau 13.12.2026): ein Gedanke, zwei Tasten — „Kostenlos
 * starten" und die eine Buchungs-Taste. Darunter das Video aus der App,
 * das von selbst stumm in Schleife läuft. Nie ein Play-Knopf: läuft es
 * nicht (Energiesparmodus, Autoplay-Sperre), steht das Poster als Bild.
 */
export default function HeroStory() {
  return (
    <section className="relative mx-auto w-full max-w-6xl px-5 pb-6 pt-12 sm:px-8 sm:pt-20 lg:px-10">
      <div className="flex flex-col items-start text-left">
        <h1 className="max-w-4xl text-ink">
          <span className="word-in" style={{ animationDelay: "0ms" }}>Schichtplanung</span>{" "}
          <span className="word-in" style={{ animationDelay: "110ms" }}>für</span>
          <br className="hidden md:block" />{" "}
          <span className="word-in" style={{ animationDelay: "220ms" }}>Reinigungsfirmen.</span>
        </h1>
        <p className="mt-5 max-w-xl text-soft">
          Einsätze planen, Schicht am Objekt starten, jede Kontrolle belegt. Die KI ist dabei.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-2.5">
          <Link
            href="/register?von=start"
            className="site-btn inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition"
          >
            Kostenlos starten
          </Link>
          <BookCall label="Gespräch buchen" className="book-call-btn inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition" />
        </div>
      </div>
      <HeroVideo />
    </section>
  );
}

function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setBlocked(true);
      return;
    }
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    v.defaultMuted = true;
    v.setAttribute("muted", "");
    const p = v.play();
    if (p) p.catch(() => setBlocked(true));
  }, []);

  return (
    <div className="relative mt-10 aspect-video w-full overflow-hidden rounded-[24px] bg-fill sm:mt-14 sm:rounded-[32px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/media/loop/poster.jpg"
        alt="Die Schifta-App im Einsatz einer Reinigungsfirma"
        className="absolute inset-0 h-full w-full object-cover"
      />
      {!blocked && (
        <video
          ref={ref}
          poster="/media/loop/poster.jpg"
          autoPlay
          muted
          loop
          playsInline
          controls={false}
          disablePictureInPicture
          disableRemotePlayback
          preload="metadata"
          tabIndex={-1}
          aria-hidden
          onPlaying={() => setPlaying(true)}
          onError={() => setBlocked(true)}
          className="site-video absolute inset-0 h-full w-full object-cover transition-opacity duration-700"
          style={{ opacity: playing ? 1 : 0 }}
        >
          <source src="/media/loop/loop.webm" type="video/webm" />
          <source src="/media/loop/loop.mp4" type="video/mp4" />
        </video>
      )}
    </div>
  );
}
