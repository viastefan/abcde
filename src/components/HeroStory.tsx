"use client";

import HeroDownload from "./HeroDownload";
import HeroCards from "./HeroCards";
import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import BrandLogo, { type BrandId } from "./BrandLogo";

const KI: { id: BrandId; name: string }[] = [
  { id: "claude", name: "Claude" },
  { id: "openai", name: "ChatGPT" },
  { id: "meta", name: "Muse" },
  { id: "cursor", name: "Cursor" },
];

/**
 * Erster Container der Startseite: fest, ohne Scroll-Effekt.
 */
export function HeroGrow({ children }: { children: ReactNode }) {
  // Kein Scroll-Effekt mehr (Stefan, 14.12.2026): fester, ruhiger Container.
  return <div className="bg-paper text-ink">{children}</div>;
}

/**
 * Hero (Stefan, 15.12.2026, 20:55 Uhr): alles linksbündig, die ganze Aussage
 * als Überschrift (kein kleiner Text), rechts die App auf einem MacBook, das
 * leicht von der Seite geneigt auf einem Schreibtisch steht.
 */
export default function HeroStory() {
  const { t } = useT();
  // Kopf liegt durchsichtig über dem Film (Klasse hero-on am <html>, weiße Schrift),
  // solange der Film oben im Bild ist.
  useEffect(() => {
    const root = document.documentElement;
    const on = () => {
      // Kopf liegt durchsichtig im Film; ab etwas Scrollen geht er weich in den weißen Glaskopf über
      const st = document.querySelector(".hero-stage");
      const bottom = st ? st.getBoundingClientRect().bottom : 0;
      void bottom; root.classList.remove("hero-on");
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); root.classList.remove("hero-on"); };
  }, []);
  // Zwei Zeilen: erster Satz, zweiter Satz.
  const full = `${t("site.hero.line1")} ${t("site.hero.line2")} ${t("site.hero.line3")}`.replace(/\s+/g, " ").trim();
  const cut = full.indexOf(". ");
  const lines = [`${t("site.hero.line1")} ${t("site.hero.line2")}`.replace(/\s+/g, " ").trim()]; void cut; void full;
  return (
    <div className="hero-stage">
    <section className="hero-ap hero-top hero-center relative mx-auto w-full max-w-[1220px] px-6 pb-10 pt-14 sm:px-10 lg:px-16">
      <h1 className="hero-h1 hero-ap-h1 hero-one text-ink">
        {lines.map((l, i) => (
          <span key={i} className="hl">{l}</span>
        ))}
      </h1>
      <p className="hero-sub">{t("site.hero.line3")}</p>
      <HeroCards
        lead={
          <>
            <div className="hero-with">
              <span className="hero-with-l">{t("site.hero.with")}</span>
              <ul className="hero-with-ul">
                {KI.map((k) => (
                  <li key={k.id}><BrandLogo id={k.id} size={20} label={k.name} /><span>{k.name}</span></li>
                ))}
              </ul>
            </div>
            <div className="hero-ap-links">
              <Link href="/probieren" className="hero-ap-btn is-dark">{t("site.hero.try")}</Link>
              <HeroDownload className="hero-ap-btn" />
            </div>
          </>
        }
      />
    </section>
    </div>
  );
}
