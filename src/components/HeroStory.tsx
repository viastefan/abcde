"use client";

import HeroClip from "./HeroClip";
import HeroDownload from "./HeroDownload";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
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
      <section className="hero-top relative mx-auto w-full max-w-6xl px-5 pb-10 pt-12 sm:px-8 sm:pb-14 sm:pt-20 lg:px-10">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-10">
        <div className="flex flex-col items-start text-left">
          {/* Headline (Stefan, 13.12.2026): kleiner, IMMER genau zwei
              Zeilen, nie bis an den rechten Rand. */}
          <h1 className="text-ink" style={{ fontSize: "clamp(26px, 7.4vw, 66px)", lineHeight: 1.04, maxWidth: "none" }}>
            <span className="block whitespace-nowrap">
              {line1.map((w, i) => (
                <span key={i}>
                  {i > 0 && " "}
                  <span className="word-in" style={{ animationDelay: `${i * 110}ms` }}>{w}</span>
                </span>
              ))}
            </span>
            <span className="block whitespace-nowrap">
              <span className="word-in" style={{ animationDelay: `${line1.length * 110}ms` }}>{t("site.hero.line2")}</span>
            </span>
          </h1>
          <p className="mt-5 max-w-xl text-soft">
            {t("site.hero.text")}
          </p>
          {/* Zwei Tasten immer in EINER Reihe; die zweite lädt die App
              und trägt ihr Zeichen. Das Gespräch steht leise darunter. */}
          <div className="mt-8 flex items-center gap-2">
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
      <HeroScrollFilm />
    </>
  );
}

/**
 * Scroll-Film (Master-Prompt, Stefan 13.12.2026): „Beim Scrollen wird das
 * Video ganz groß und es werden Sachen darauf eingeblendet, wie es
 * funktioniert." Die Bühne startet als runde Karte unter der Headline,
 * wächst beim Scrollen bis an alle Ränder (clip-path), das Handy mit der
 * echten App-Aufnahme wird größer, dann blenden sich vier Schritte ein —
 * einer nach dem anderen, mit Fortschritt. Bei „Bewegung reduzieren"
 * steht alles still als Bühne mit Liste.
 */
const FILM_STEPS = [
  { n: "01", title: "site.film.1.title", text: "site.film.1.text" },
  { n: "02", title: "site.film.2.title", text: "site.film.2.text" },
  { n: "03", title: "site.film.3.title", text: "site.film.3.text" },
  { n: "04", title: "site.film.4.title", text: "site.film.4.text" },
];

function HeroScrollFilm() {
  const wrap = useRef<HTMLElement>(null);
  const [step, setStep] = useState(-1);
  const [still, setStill] = useState(false);
  const { t } = useT();

  useEffect(() => {
    // Handy (Stefan, 13.12.2026, 18:46 Uhr — „geht das mobil überhaupt
    // oder besser rauslassen?"): Auf schmalen Bildschirmen gibt es keinen
    // angehefteten Scroll-Film — vier Bildschirmhöhen an einer Stelle
    // sind dort mühsam. Stattdessen stehen Video und Schritte ruhig
    // untereinander, so als scrollte man einfach die Seite.
    const narrow = window.matchMedia("(max-width: 899.98px)");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || narrow.matches) {
      setStill(true);
      return;
    }
    const onNarrow = () => narrow.matches && setStill(true);
    narrow.addEventListener("change", onNarrow);
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = wrap.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = Math.max(1, r.height - window.innerHeight);
      // Vorlauf: die Bühne wächst schon, während sie heranrollt.
      const pre = Math.min(1, Math.max(0, 1 - r.top / (window.innerHeight * 0.9)));
      const p = Math.min(1, Math.max(0, -r.top / span));
      const g = Math.min(1, pre * 0.55 + Math.min(1, p / 0.18) * 0.45);
      el.style.setProperty("--g", g.toFixed(4));
      el.style.setProperty("--p", p.toFixed(4));
      const s = p < 0.2 ? -1 : Math.min(FILM_STEPS.length - 1, Math.floor(((p - 0.2) / 0.76) * FILM_STEPS.length));
      setStep((cur) => (cur === s ? cur : s));
      // Am Ende blendet der Farbgrund zurück zum Seitengrund — kein
      // harter Farbwechsel zum nächsten Abschnitt.
      el.toggleAttribute("data-out", p > 0.965);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      narrow.removeEventListener("change", onNarrow);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  if (still) {
    return (
      <section className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
        {/* Ohne Container: nur das Handy mit der echten Aufnahme. */}
        <div className="relative flex w-full justify-center pt-2">
          <div className="hero-phone hs-still-phone relative aspect-[9/16] w-full max-w-[300px] overflow-hidden rounded-[34px] sm:max-w-[360px] sm:rounded-[44px]">
            <HeroVideo />
          </div>
        </div>
        <ol className="mt-12 grid gap-9 md:grid-cols-4">
          {FILM_STEPS.map((x) => (
            <li key={x.n}>
              <h3>{t(x.title)}</h3>
              <p className="mt-2 text-soft">{t(x.text)}</p>
            </li>
          ))}
        </ol>
      </section>
    );
  }

  return (
    <section ref={wrap} className="hs-wrap relative" style={{ height: "420vh", ["--g" as string]: 0, ["--p" as string]: 0 } as CSSProperties} aria-label={t("site.film.label")}>
      <div className="sticky top-14 h-[calc(100svh-56px)] overflow-hidden">
        {/* Kein Container mehr (Stefan, 13.12.2026, 18:46 Uhr): Der Grund
            ist die Seite selbst — und mit jedem Schritt wechselt er die
            Farbe, vollflächig und weich. */}
        <div className="hs-bg absolute inset-0" data-step={step} aria-hidden>
          {FILM_STEPS.map((x, i) => (
            <span key={x.n} className={`hs-tone hs-tone-${i + 1} ${i === step ? "is-on" : ""}`} />
          ))}
        </div>
        {/* Handy mit der echten App-Aufnahme */}
        <div className="hs-phone-wrap absolute inset-0 flex items-center justify-center">
          <div className="hs-phone hero-phone relative aspect-[9/16] overflow-hidden">
            <HeroVideo />
          </div>
        </div>
        {/* Schritte */}
        <div className="pointer-events-none absolute inset-0 mx-auto flex w-full max-w-6xl items-end px-5 pb-6 sm:px-8 lg:items-center lg:px-10 lg:pb-0">
          <div className="relative w-full lg:w-[42%]">
            <div className="grid items-end lg:items-center">
            {FILM_STEPS.map((x, i) => (
              <div
                key={x.n}
                className={`hs-cap [grid-area:1/1] ${i === step ? "is-on" : i < step ? "is-past" : ""}`}
                aria-hidden={i !== step}
              >
                <p className="hs-n">{x.n}</p>
                <p className="hs-t" role="heading" aria-level={3}>{t(x.title)}</p>
                <p className="hs-x">{t(x.text)}</p>
              </div>
            ))}
            </div>
            <div className={`hs-dots mt-5 flex gap-1.5 transition-opacity duration-500 ${step >= 0 ? "opacity-100" : "opacity-0"}`} aria-hidden>
              {FILM_STEPS.map((x, i) => (
                <span key={x.n} className={`h-1.5 rounded-full transition-all duration-500 ${i === step ? "w-7 bg-ink" : "w-1.5 bg-ink/25"}`} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const { t } = useT();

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
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/media/loop/poster.jpg"
        alt={t("site.hero.videoAlt")}
        className="absolute inset-0 h-full w-full object-cover object-top"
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
          className="site-video absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-700"
          style={{ opacity: playing ? 1 : 0 }}
        >
          <source src="/media/loop/loop.webm" type="video/webm" />
          <source src="/media/loop/loop.mp4" type="video/mp4" />
        </video>
      )}
    </>
  );
}
