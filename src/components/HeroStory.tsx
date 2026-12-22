"use client";

import HeroDownload from "./HeroDownload";
import HeroCards from "./HeroCards";
import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import BrandLogo, { type BrandId } from "./BrandLogo";
import Iris from "./Iris";

const KI: { id: BrandId; name: string }[] = [
  { id: "claude", name: "Claude" },
  { id: "openai", name: "ChatGPT" },
  { id: "meta", name: "Muse" },
  { id: "cursor", name: "Cursor" },
  { id: "gemini", name: "Gemini" },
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

const BUENDEL = ["/photos/m/fenster-reinigung-1.webp", "/photos/m/reinigungswagen-1.webp", "/photos/m/kueche-reinigung-1.webp"];

/** Kleine 3D-Uhr: Zeiterfassung auf einen Blick (reines SVG, grau, glaenzend). */
function Uhr3D() {
  return (
    <svg className="hbd-uhr" viewBox="3 2 58 58" aria-hidden>
      <defs>
        <radialGradient id="hbR" cx=".34" cy=".26" r=".9"><stop offset="0" stopColor="#ffffff" /><stop offset=".55" stopColor="#dbe6ff" /><stop offset="1" stopColor="#8fb0ff" /></radialGradient>
        <linearGradient id="hbB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8fb6ff" /><stop offset=".5" stopColor="#1f6bff" /><stop offset="1" stopColor="#0d1742" /></linearGradient>
        <radialGradient id="hbD" cx=".4" cy=".3" r=".9"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#eaf0ff" /></radialGradient>
      </defs>
      <circle cx="32" cy="31" r="28" fill="url(#hbB)" />
      <circle cx="32" cy="31" r="24" fill="url(#hbR)" />
      <circle cx="32" cy="31" r="21" fill="url(#hbD)" />
      {[0, 90, 180, 270].map((a) => <rect key={a} x="31" y="12" width="2" height="4.5" rx="1" fill="#5b7bd6" transform={`rotate(${a} 32 31)`} />)}
      <path d="M32 31V18" stroke="#0d1742" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M32 31l8.5 5" stroke="#0d1742" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="32" cy="31" r="2.6" fill="#0d1742" />
      <path d="M13 22a21 21 0 0 1 14-10" stroke="rgba(255,255,255,.85)" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

const MIT_ZEICHEN: boolean = false;

function Buendel() {
  return (
    <span className="hbd" aria-hidden>
      <span className="hbd-fotos">
        {BUENDEL.map((src) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src} src={src} alt="" draggable={false} />
        ))}
      </span>
      <Uhr3D />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="hbd-mop" src="/icons3d/bunt/wischmop.png" alt="" draggable={false} />
    </span>
  );
}

function ZeileMitBuendel({ l, de }: { l: string; de: boolean }) {
  const i = l.indexOf(" ");
  if (!de || i < 0) return <>{l}</>;
  // Uhr und Mopp stehen seit 22.12.2026 nicht mehr in der Zeile (Stefan: „raus, aber merken“). Zum Zurückholen: MIT_ZEICHEN = true.
  return MIT_ZEICHEN ? <>{l.slice(0, i)} <Buendel /> {l.slice(i + 1)}</> : <>{l.slice(0, i)} {l.slice(i + 1)}</>;
}

export default function HeroStory() {
  const { t, lang } = useT();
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
  const lines = [t("site.hero.line1").trim(), t("site.hero.line2").trim()]; void cut; void full;
  return (
    <div className="hero-stage">
    <section className="hero-ap hero-top hero-center relative mx-auto w-full max-w-[1220px] px-6 pb-10 pt-14 sm:px-10 lg:px-16">
      <div className="hero-auftakt" aria-hidden><Iris size={96} tone="blau" state="generating" /><span>{t("site.ah.z1")}</span></div>
      <h1 className="hero-h1 hero-ap-h1 hero-one text-ink">
        {lines.map((l, i) => (
          <span key={i} className="hl">{i === 1 ? <ZeileMitBuendel l={l} de={lang === "de"} /> : <>{l}{" "}</>}</span>
        ))}
      </h1>
      <p className="hero-sub">
        <span className="hero-sub-b">
          <span className="hero-with-l">{t("site.hero.with").split("{a}").map((x, i) => (i === 0 ? x : <span key={i}><span className="hero-aven" aria-hidden><Iris size={30} tone="grau" /></span>{x}</span>))}</span>{" "}
          {KI.map((k, i) => (
            <span key={k.id} className="hero-with-i"><BrandLogo id={k.id} size={20} label={k.name} /><span>{k.name}{i < KI.length - 1 ? "," : "."}</span></span>
          ))}
        </span>
      </p>
      <HeroCards
        lead={
          <>
            <div className="hero-ap-links">
              <Link href="/demo-start" prefetch className="hero-ap-btn is-dark">{t("site.hero.try")}</Link>
              <HeroDownload className="hero-ap-btn" />
            </div>
            <Link href="/ablauf" prefetch className="site-arrow-link hero-more">{t("site.hero.more")} <span aria-hidden>→</span></Link>
          </>
        }
      />
    </section>
    </div>
  );
}
