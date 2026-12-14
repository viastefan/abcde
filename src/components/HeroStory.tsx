"use client";

import HeroClip from "./HeroClip";
import HeroDownload from "./HeroDownload";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import BookCall from "./BookCall";
import { useT } from "@/lib/i18n/client";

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
  const { t } = useT();
  const line1 = t("site.hero.line1").split(" ");
  return (
    <>
      <section className="hero-top relative mx-auto w-full max-w-6xl px-5 pb-10 pt-20 sm:px-8 sm:pb-16 sm:pt-32 lg:px-10 lg:pt-36">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-10">
        <div className="flex flex-col items-start text-left">
          {/* Headline 2.0 (Stefan, 14.12.2026, 00:59 Uhr): kleiner, mehr
              Zeilen, EIN Satzbild — der Anspruch kräftig, die Erklärung
              im selben Satz grau weiter, gleiche Schrift. */}
          <h1 className="hero-h1 text-ink">
            {line1.map((w, i) => (
              <span key={i}>
                {i > 0 && " "}
                <span className="word-in" style={{ animationDelay: `${i * 90}ms` }}>{w}</span>
              </span>
            ))}{" "}
            <span className="word-in serif-i" style={{ animationDelay: `${line1.length * 90}ms` }}>{t("site.hero.line2")}</span>{" "}
            <span className="lead-soft word-in" style={{ animationDelay: `${(line1.length + 1) * 90}ms` }}>{t("site.hero.text")}</span>
          </h1>
          {/* Zwei Tasten immer in EINER Reihe; die zweite lädt die App
              und trägt ihr Zeichen. Das Gespräch steht leise darunter. */}
          <div className="mt-8 flex flex-wrap items-center gap-2">
            <Link
              href="/register?von=start"
              className="site-btn inline-flex h-11 items-center whitespace-nowrap rounded-full px-5 text-[15px] font-bold transition sm:h-12 sm:px-6 sm:text-[16px]"
            >
              {t("site.cta.start")}
            </Link>
            <HeroDownload className="book-call-btn inline-flex h-11 items-center whitespace-nowrap rounded-full px-4 text-[15px] font-bold transition sm:h-12 sm:px-5 sm:text-[16px]" />
          </div>
          <BookCall label={t("site.hero.bookLine")} className="hero-book mt-5 inline-flex items-center text-[15px] font-bold transition" />
        </div>
        <HeroClip className="mx-auto w-full max-w-[520px] lg:mr-0" />
        </div>
      </section>
    </>
  );
}
