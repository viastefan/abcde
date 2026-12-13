"use client";

import DachMap from "./DachMap";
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
    <>
      <section className="relative mx-auto w-full max-w-6xl px-5 pb-10 pt-12 sm:px-8 sm:pb-14 sm:pt-20 lg:px-10">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-10">
        <div className="flex flex-col items-start text-left">
          {/* Headline (Stefan, 13.12.2026): kleiner, IMMER genau zwei
              Zeilen, nie bis an den rechten Rand. */}
          <h1 className="text-ink" style={{ fontSize: "clamp(26px, 7.4vw, 66px)", lineHeight: 1.04, maxWidth: "none" }}>
            <span className="block whitespace-nowrap">
              <span className="word-in" style={{ animationDelay: "0ms" }}>Schichtplanung</span>{" "}
              <span className="word-in" style={{ animationDelay: "110ms" }}>für</span>
            </span>
            <span className="block whitespace-nowrap">
              <span className="word-in" style={{ animationDelay: "220ms" }}>Reinigungsfirmen.</span>
            </span>
          </h1>
          <p className="mt-5 max-w-xl text-soft">
            Einsätze planen, Schicht am Objekt starten, jede Kontrolle belegt. Die KI ist dabei.
          </p>
          {/* Zwei Tasten immer in EINER Reihe (Handy: 13.12.2026). */}
          <div className="mt-8 flex items-center gap-2">
            <Link
              href="/register?von=start"
              className="site-btn inline-flex h-11 items-center whitespace-nowrap rounded-full px-5 text-[15px] font-bold transition sm:h-12 sm:px-6 sm:text-[16px]"
            >
              Kostenlos starten
            </Link>
            <BookCall label="Gespräch buchen" className="book-call-btn inline-flex h-11 items-center whitespace-nowrap rounded-full px-5 text-[15px] font-bold transition sm:h-12 sm:px-6 sm:text-[16px]" />
          </div>
        </div>
        <DachMap className="mx-auto w-full max-w-[300px] sm:max-w-[380px] lg:mr-0 lg:max-w-[440px]" />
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
  { n: "01", title: "Der Plan steht.", text: "Jeder sieht morgens seinen Einsatz, mit Objekt und Uhrzeit." },
  { n: "02", title: "Schicht startet am Objekt.", text: "Ein Tipp vor Ort. Schifta prüft den Standort nur beim Start." },
  { n: "03", title: "Bereiche abhaken, Foto dazu.", text: "Jede Kontrolle ist belegt und fälschungssicher verkettet." },
  { n: "04", title: "Die KI schreibt den Bericht.", text: "Stunden, Nachträge, Berichte. Du bestätigst nur noch." },
];

function HeroScrollFilm() {
  const wrap = useRef<HTMLElement>(null);
  const [step, setStep] = useState(-1);
  const [still, setStill] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStill(true);
      return;
    }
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
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  if (still) {
    return (
      <section className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
        <div className="hero-stage relative flex w-full justify-center overflow-hidden rounded-[28px] bg-fill px-6 pt-8 sm:rounded-[36px] sm:pt-14">
          <div className="hero-phone relative aspect-[9/16] w-full max-w-[300px] overflow-hidden rounded-t-[34px] sm:max-w-[360px] sm:rounded-t-[44px]">
            <HeroVideo />
          </div>
        </div>
        <ol className="mt-10 grid gap-8 md:grid-cols-4">
          {FILM_STEPS.map((x) => (
            <li key={x.n}>
              <h3>{x.title}</h3>
              <p className="mt-2 text-soft">{x.text}</p>
            </li>
          ))}
        </ol>
      </section>
    );
  }

  return (
    <section ref={wrap} className="hs-wrap relative" style={{ height: "420vh", ["--g" as string]: 0, ["--p" as string]: 0 } as CSSProperties} aria-label="So funktioniert Schifta">
      <div className="sticky top-14 h-[calc(100svh-56px)] overflow-hidden">
        {/* Bühne: wächst von der runden Karte bis an alle Ränder. */}
        <div className="hs-stage absolute inset-0" />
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
                <p className="hs-t" role="heading" aria-level={3}>{x.title}</p>
                <p className="hs-x">{x.text}</p>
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
        alt="Die Schifta-App im Einsatz einer Reinigungsfirma"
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
