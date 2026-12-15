"use client";

import { useEffect } from "react";

/**
 * Scroll-Effekte für die ganze Startseite (Stefan, 15.12.2026, 21:00 Uhr):
 * 1. Einblenden: Abschnitte gleiten weich von unten ein (Blur, Skalierung).
 * 2. Tiefe: Hero-Überschrift schrumpft und blendet aus, die Container wandern
 *    langsamer als die Seite, der Foto-Kreis dreht sich mit dem Scrollen.
 * 3. Fortschrittsband oben in Kupfer.
 * Mit „weniger Bewegung" im System bleibt alles ruhig und sichtbar.
 */
export default function ScrollFx() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    const targets = Array.from(
      document.querySelectorAll<HTMLElement>("main > div.mx-auto > *, .welt-text, .hero-cards"),
    );
    const vh = window.innerHeight;
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("fx-in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.08, rootMargin: "0px 0px -6% 0px" },
    );
    targets.forEach((el) => {
      if (el.getBoundingClientRect().top < vh * 0.9) return; // schon im Bild
      el.classList.add("fx");
      io.observe(el);
    });

    let raf = 0;
    const tick = () => {
      raf = 0;
      const y = window.scrollY;
      const max = Math.max(1, root.scrollHeight - window.innerHeight);
      root.style.setProperty("--sy", String(Math.min(y, 1600)));
      root.style.setProperty("--sp", String(y / max));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    tick();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return <div className="fx-bar" aria-hidden />;
}
