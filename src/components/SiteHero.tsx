"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteIris from "./SiteIris";

/**
 * Hero der Website, neu und ruhig (Stefan, 13.12.2026: „komplett clean
 * wie bei Claude, aber mit Mini-Video-Container darunter"): mittig die
 * Schifta Iris, eine Überschrift, ein Satz, zwei Aktionen — darunter
 * ein kleiner Video-Container mit der echten App am Desktop und am
 * Handy. Keine Info-Leiste, keine Ebenen übereinander, kein Mikrotext.
 */
export default function SiteHero() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col items-center px-5 pb-6 pt-14 text-center sm:px-8 sm:pt-20">
      <SiteIris size={92} words={["Hallo", "Los", "Fertig"]} seed={1} />
      <h1 className="mt-7 max-w-3xl text-[44px] font-bold leading-[1.02] tracking-[-0.035em] sm:text-[68px]">
        Zeiterfassung für Reinigungsteams.
      </h1>
      <p className="mt-5 max-w-lg text-[17px] font-medium leading-[1.5] text-soft sm:text-[19px]">
        Schicht starten, Rundgang dokumentieren. Den Rest erledigt Schifta.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/register"
          className="rounded-full bg-primary px-7 py-3.5 text-[15.5px] font-semibold text-white transition hover:bg-primary/85"
        >
          Kostenlos starten
        </Link>
        <Link
          href="#demo"
          className="rounded-full bg-fill px-7 py-3.5 text-[15.5px] font-semibold text-ink transition hover:bg-line"
        >
          Demo ausprobieren
        </Link>
      </div>

      {/* Mini-Video-Container: die echte App, stumm in Schleife. */}
      <div className="relative mt-14 w-full max-w-[760px] sm:mt-16">
        <div className="overflow-hidden rounded-[22px] bg-white p-2 shadow-[0_30px_80px_-40px_rgba(19,23,34,0.45)] sm:rounded-[28px] sm:p-2.5">
          <video
            className="aspect-[16/10] w-full rounded-[16px] bg-fill object-cover sm:rounded-[20px]"
            src="/media/login/app-demo.mp4"
            poster="/media/login/app-demo-poster.jpg"
            autoPlay={!still}
            muted
            loop
            playsInline
            preload="metadata"
            aria-label="Die Schifta-App am Desktop: Übersicht, Kalender und Aufgaben"
          />
        </div>
        <div className="absolute -bottom-8 -right-2 hidden w-[132px] overflow-hidden rounded-[26px] bg-inkfix p-[6px] shadow-2xl sm:block lg:-right-10 lg:w-[150px]">
          <video
            className="aspect-[9/19] w-full rounded-[21px] object-cover"
            autoPlay={!still}
            muted
            loop
            playsInline
            preload="metadata"
            poster="/media/loop/poster.jpg"
            aria-label="Die Schifta-App am Handy mit laufender Schicht"
          >
            <source src="/media/loop/loop.webm" type="video/webm" />
            <source src="/media/loop/loop.mp4" type="video/mp4" />
          </video>
        </div>
      </div>
    </section>
  );
}
