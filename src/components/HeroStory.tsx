"use client";

import HeroClip from "./HeroClip";
import HeroDownload from "./HeroDownload";
import type { ReactNode } from "react";
import Link from "next/link";
import BookCall from "./BookCall";
import { useT } from "@/lib/i18n/client";

/**
 * Erster Container der Startseite: fest, ohne Scroll-Effekt.
 */
export function HeroGrow({ children }: { children: ReactNode }) {
  // Kein Scroll-Effekt mehr (Stefan, 14.12.2026): fester, ruhiger Container.
  return <div className="bg-paper text-ink">{children}</div>;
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
      <section className="hero-top hero-center relative mx-auto w-full max-w-6xl px-5 pb-14 pt-24 sm:px-8 sm:pb-20 sm:pt-28 lg:px-10 lg:pt-32">
        <div className="flex flex-col items-center gap-12 sm:gap-16">
        <div className="flex flex-col items-center text-center">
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
          <div className="mt-9 flex flex-wrap items-center justify-center gap-2">
            <HeroDownload className="site-btn inline-flex h-11 items-center whitespace-nowrap rounded-full px-5 text-[15px] font-bold transition sm:h-12 sm:px-6 sm:text-[16px]" />
            <Link
              href="/register?von=start"
              className="book-call-btn inline-flex h-11 items-center whitespace-nowrap rounded-full px-4 text-[15px] font-bold transition sm:h-12 sm:px-5 sm:text-[16px]"
            >
              {t("site.cta.start")}
              <span aria-hidden className="ml-1.5">→</span>
            </Link>
          </div>
          <BookCall label={t("site.hero.bookLine")} className="hero-book mt-5 inline-flex items-center text-[15px] font-bold transition" />
        </div>
        <HeroClip className="mx-auto w-full max-w-[920px]" />
        </div>
      </section>
    </>
  );
}
