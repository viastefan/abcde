"use client";

import { useEffect, useRef } from "react";

/**
 * Hero-Film (Stefan, 15.12.2026, 22:43): statt der Laptop-Grafik läuft ein
 * stiller Loop der App am echten MacBook, ganz breit und ohne Kasten. Die helle
 * Wand des Films löst sich an den Rändern in die Seite auf. Läuft nur, wenn er
 * im Bild ist, und nicht bei „weniger Bewegung“.
 */
export default function HeroFilm() {
  const v = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = v.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Handy: Autoplay kann erst nach dem ersten Antippen/Scrollen starten (Strom-Sparmodus), dann nachholen.
    const retry = () => { if (el.paused) void el.play().catch(() => undefined); };
    window.addEventListener("touchstart", retry, { once: true, passive: true });
    window.addEventListener("scroll", retry, { once: true, passive: true });
    el.addEventListener("loadeddata", retry);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void el.play().catch(() => undefined);
      else el.pause();
    }, { threshold: 0.2 });
    io.observe(el);
    return () => { io.disconnect(); window.removeEventListener("touchstart", retry); window.removeEventListener("scroll", retry); el.removeEventListener("loadeddata", retry); };
  }, []);

  return (
    <div className="hero-film" aria-hidden>
      <video ref={v} poster="/media/serie/desktop/konnektoren-poster.jpg?v=10" autoPlay muted loop playsInline preload="auto">
        <source src="/media/serie/desktop/konnektoren.mp4?v=10" type="video/mp4" />
        <source src="/media/serie/desktop/konnektoren.webm?v=10" type="video/webm" />
      </video>
    </div>
  );
}
