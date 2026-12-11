"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import AppShowcase from "@/components/AppShowcase";
import { PhoneShot } from "@/components/SiteChrome";

/**
 * Hero-Bühne + Scroll-Story (Linear-Gerüst + Stefans Vorgaben):
 * - Die Bühne wächst beim Scrollen auf volle Breite und endet im
 *   Dunkel der letzten Stufe — der folgende Abschnitt (Demo) trägt
 *   dasselbe Dunkel, der Übergang ist nahtlos.
 * - Stufen wechseln HART (kein Geister-Überlagern): Eine Stufe ist
 *   vollständig draußen, bevor die nächste erscheint.
 * - Geräte abwechselnd RECHTS/LINKS, Text gegenüber; 3D-Raum über
 *   Perspektive + Parallax (nur transform/opacity).
 * - Letzte Stufe: Die App in einer echten Hand (Foto) — der Screen
 *   fällt beim Scrollen in die Hand hinein.
 * Reduced Motion / kein JS: Stufen ruhig untereinander, kein Pinning.
 */
const STAGES = [
  { bg: "#ffffff", dark: false },
  { bg: "#e4e9fb", dark: false },
  { bg: "#ebe8f6", dark: false },
  { bg: "#171410", dark: true },
];

const STAGE_CONTENT = [
  {
    kicker: "Aufgaben",
    title: "Jeder Einsatz. Klar geregelt.",
    text: "Bereiche als Tags, Fortschritt auf einen Blick — dein Team weiß, was zu tun ist.",
    img: "/screens/aufgaben.png",
    alt: "Schifta Aufgaben-Ansicht mit Bereichen und Fortschritt",
    side: "right" as const,
  },
  {
    kicker: "KI-Chat",
    title: "Frag einfach. Die KI macht den Rest.",
    text: "Hinschreiben statt klicken: Die KI plant, trägt ein und legt dir alles zur Bestätigung vor.",
    img: "/screens/chat.png",
    alt: "Schifta KI-Chat als aufziehbares Blatt über der App",
    side: "left" as const,
  },
];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Harter Stufen-Switch: Gewicht fällt steil — in der Mitte des
    Wechsels sind beide Stufen unsichtbar (nie Geister-Bilder). */
const hardW = (sf: number, i: number) => clamp01(1 - Math.abs(sf - i) * 4);

function StageText({ idx, dark }: { idx: number; dark: boolean }) {
  const c = STAGE_CONTENT[idx];
  return (
    <div className={`max-w-xl ${dark ? "text-paper" : "text-ink"}`}>
      <h2 className="text-4xl font-bold leading-[1.02] tracking-[-0.01em] sm:text-6xl">{c.title}</h2>
      <p className={`mt-4 max-w-md text-[16.5px] leading-[1.55] ${dark ? "text-paper/70" : "text-soft"}`}>
        {c.text}
      </p>
    </div>
  );
}

/** Die App in einer echten Hand: Foto (Unsplash, Nachweis in
    /photos/HAND-CREDIT.md) + echter App-Screen als Overlay.
    `w` steuert das Hineinfallen des Screens in die Hand. */
function HandShot({ w }: { w: number }) {
  const fall = 1 - w;
  return (
    <div className="relative mx-auto w-full max-w-[520px]">
      <div className="relative aspect-[3/2] overflow-hidden rounded-[26px] shadow-2xl ring-1 ring-white/15">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/photos/hand-phone.jpg"
          alt="Hand hält ein Smartphone, auf dem die Schifta-App läuft"
          className="h-full w-full object-cover"
          loading="lazy"
        />
        <div
          className="absolute overflow-hidden"
          style={{
            left: "38.3%",
            top: "6.8%",
            width: "39.2%",
            height: "83.5%",
            borderRadius: "14px",
            transform: `translateY(${fall * -54}px) rotate(${-2.2 - fall * 6}deg) scale(${1 + fall * 0.05})`,
            opacity: Math.min(1, w * 1.7),
            boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.25)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/screens/admin-heute.png" alt="" className="h-full w-full object-cover object-top" />
        </div>
      </div>
      <p className="mt-3 text-center text-[12.5px] font-medium text-paper/55">
        Echte Hand, echte App — Schifta auf dem Handy deines Teams.
      </p>
    </div>
  );
}

function HandStageText({ dark }: { dark: boolean }) {
  return (
    <div className={`max-w-xl ${dark ? "text-paper" : "text-ink"}`}>
      <h2 className="text-4xl font-bold leading-[1.02] tracking-[-0.01em] sm:text-6xl">
        Alles im Blick. Überall.
      </h2>
      <p className={`mt-4 max-w-md text-[16.5px] leading-[1.55] ${dark ? "text-paper/70" : "text-soft"}`}>
        Wer arbeitet wo, was ist erledigt, was fehlt — live in deiner Hand, für Inhaber und
        Teamleitung.
      </p>
    </div>
  );
}

export default function HeroStory() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [fx, setFx] = useState(false);
  const [p, setP] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setFx(true);
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = trackRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const total = el.offsetHeight - window.innerHeight;
        const done = Math.min(1, Math.max(0, -rect.top / Math.max(1, total)));
        setP(done);
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  if (!fx) {
    return (
      <>
        <section className="overflow-hidden rounded-[28px] bg-paper px-5 pb-10 pt-12 ring-1 ring-line sm:px-8 sm:pt-16">
          <HeroHeadline />
          <div className="mt-10">
            <AppShowcase />
          </div>
        </section>
        {STAGE_CONTENT.map((c, i) => (
          <section
            key={c.kicker}
            className="mt-6 grid items-center gap-8 rounded-[28px] px-5 py-12 sm:px-8 md:grid-cols-2"
            style={{ backgroundColor: STAGES[i + 1].bg }}
          >
            <div className={c.side === "left" ? "md:order-2" : ""}>
              <StageText idx={i} dark={STAGES[i + 1].dark} />
            </div>
            <div className={`mx-auto w-full max-w-[280px] ${c.side === "left" ? "md:order-1" : ""}`}>
              <PhoneShot src={c.img} alt={c.alt} />
            </div>
          </section>
        ))}
        <section
          className="mt-6 grid items-center gap-8 rounded-[28px] px-5 py-12 sm:px-8 md:grid-cols-2"
          style={{ backgroundColor: STAGES[3].bg }}
        >
          <HandStageText dark />
          <HandShot w={1} />
        </section>
      </>
    );
  }

  const sf = p * (STAGES.length - 1);
  const expand = Math.min(1, p / 0.08);
  const side = Math.round((1 - expand) * 18);
  const radius = Math.round((1 - expand) * 28);
  const active = Math.round(sf);

  return (
    <div ref={trackRef} className="relative" style={{ height: "380vh" }}>
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <div className="absolute inset-0" style={{ clipPath: `inset(0px ${side}px round ${radius}px)` }}>
          {STAGES.map((s, i) => (
            <div
              key={i}
              aria-hidden
              className="absolute inset-0"
              style={{ backgroundColor: s.bg, opacity: Math.max(0, 1 - Math.abs(sf - i) * 1.6) }}
            />
          ))}
          <div className="relative z-10 mx-auto h-full w-full max-w-6xl px-5 sm:px-8 lg:px-10 [perspective:1400px]">
            {/* Stufe 1: Hero */}
            {(() => {
              const w = hardW(sf, 0);
              return (
                <div
                  className="relative flex h-full flex-col pb-8 pt-24"
                  style={{
                    opacity: w,
                    transform: `translateY(${(sf - 0) * -26}px)`,
                    pointerEvents: active === 0 ? "auto" : "none",
                    visibility: w <= 0.01 ? "hidden" : "visible",
                  }}
                >
                  <HeroHeadline />
                  <div
                    className="mt-8 min-h-0 flex-1"
                    style={{ transform: `rotateX(${(1 - w) * 4}deg) scale(${0.96 + w * 0.04})` }}
                  >
                    <AppShowcase />
                  </div>
                  <FloatingCards p={p} />
                </div>
              );
            })()}
            {/* Stufen 2–3: Text/Gerät abwechselnd links/rechts */}
            {STAGE_CONTENT.map((c, i) => {
              const stageIdx = i + 1;
              const w = hardW(sf, stageIdx);
              const dir = c.side === "left" ? -1 : 1;
              return (
                <div
                  key={c.kicker}
                  className="absolute inset-0 flex items-center px-5 pt-16 sm:px-8 lg:px-10"
                  style={{
                    opacity: w,
                    pointerEvents: active === stageIdx ? "auto" : "none",
                    visibility: w <= 0.01 ? "hidden" : "visible",
                  }}
                >
                  <div className="mx-auto grid w-full max-w-6xl items-center gap-10 md:grid-cols-2">
                    <div
                      className={c.side === "left" ? "md:order-2" : ""}
                      style={{ transform: `translateY(${(sf - stageIdx) * 16}px)` }}
                    >
                      <StageText idx={i} dark={STAGES[stageIdx].dark} />
                    </div>
                    <div
                      className={`mx-auto w-full max-w-[270px] sm:max-w-[300px] ${c.side === "left" ? "md:order-1" : ""}`}
                      style={{
                        transform: `rotateY(${dir * (1 - w) * 16}deg) rotateX(2.5deg) scale(${0.92 + w * 0.08}) translateY(${(1 - w) * 26}px)`,
                        transformStyle: "preserve-3d",
                      }}
                    >
                      <PhoneShot src={c.img} alt={c.alt} />
                    </div>
                  </div>
                </div>
              );
            })}
            {/* Stufe 4: Hand */}
            {(() => {
              const w = hardW(sf, 3);
              return (
                <div
                  className="absolute inset-0 flex items-center px-5 pt-16 sm:px-8 lg:px-10"
                  style={{
                    opacity: w,
                    pointerEvents: active === 3 ? "auto" : "none",
                    visibility: w <= 0.01 ? "hidden" : "visible",
                  }}
                >
                  <div className="mx-auto grid w-full max-w-6xl items-center gap-10 md:grid-cols-2">
                    <div style={{ transform: `translateY(${(sf - 3) * 16}px)` }}>
                      <HandStageText dark />
                    </div>
                    <HandShot w={w} />
                  </div>
                </div>
              );
            })()}
            {/* Stufen-Punkte */}
            <div className="pointer-events-none absolute right-5 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2 sm:right-8" aria-hidden>
              {STAGES.map((_, i) => (
                <span
                  key={i}
                  className={`w-2 rounded-full transition-all duration-300 ${
                    active === i ? "h-6" : "h-2"
                  } ${STAGES[active].dark ? "bg-paper" : "bg-ink"} ${active === i ? "" : "opacity-30"}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Schwebende Anwendungs-Kärtchen + Mini-Video im Hero (Stefan,
 * 15:09 Uhr, claude.com-Muster): kleine Use-Case-Karten mit Bild
 * schweben mit sanfter Eigenbewegung um die Headline; das kleine
 * Erklär-Video sitzt als Karte über der Demo-Bühne. Nur ab xl —
 * darunter bleibt der Hero ruhig. Parallax über den Wrapper,
 * Eigenbewegung über die CSS-Animation (transform/opacity, 60 fps).
 */
function FloatingCards({ p }: { p: number }) {
  const cards = [
    { img: "/photos/team-einsatz-fenster.jpg", label: "Rundgang dokumentiert", cls: "right-8 top-24", anim: "animate-floaty" },
    { img: "/photos/reinigung-einsatz.jpg", label: "Team im Einsatz", cls: "right-64 top-[330px]", anim: "animate-floaty-slow" },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 z-20 hidden xl:block" aria-hidden>
      {cards.map((c, i) => (
        <div key={c.label} className={`absolute ${c.cls}`} style={{ transform: `translateY(${p * (i === 0 ? -34 : -18)}px)` }}>
          <figure className={`${c.anim} w-44 overflow-hidden rounded-2xl bg-paper shadow-card ring-1 ring-line`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.img} alt="" className="h-20 w-full object-cover" loading="lazy" />
            <figcaption className="px-3 py-2 text-[12px] font-bold leading-tight text-ink">{c.label}</figcaption>
          </figure>
        </div>
      ))}
      <div className="absolute bottom-16 right-8" style={{ transform: `translateY(${p * -46}px)` }}>
        <figure className="animate-floaty-slow pointer-events-auto w-[168px] overflow-hidden rounded-2xl bg-ink shadow-card ring-1 ring-ink/20">
          <video
            src="/media/loop/loop.mp4"
            poster="/media/loop/poster.jpg"
            autoPlay
            muted
            loop
            playsInline
            className="aspect-[9/14] w-full object-cover"
          />
          <figcaption className="px-3 py-2 text-[12px] font-bold leading-tight text-paper">
            Schifta in 16 Sekunden
          </figcaption>
        </figure>
      </div>
    </div>
  );
}

function HeroHeadline() {
  return (
    <div className="flex flex-col items-center text-center">
      {/* H1 (Stefan, 11.12.2026, 15:41 + 16:03 Uhr): direktes
          Angebots-Statement, auf Reinigung gelenkt, zentriert,
          am Desktop genau zwei Zeilen. */}
      <h1 className="max-w-3xl text-[40px] font-bold leading-[1.02] tracking-[-0.015em] sm:text-6xl lg:text-[64px]">
        {/* Liquid-Glass-Wort-Reveal (Stefan, 16:06 Uhr): Wörter
            fließen nacheinander weich ein. */}
        <span className="word-in" style={{ animationDelay: "0ms" }}>Zeiterfassung</span>{" "}
        <span className="word-in" style={{ animationDelay: "110ms" }}>für</span>
        <br className="hidden md:block" />{" "}
        <span className="word-in" style={{ animationDelay: "220ms" }}>Reinigungsteams.</span>
      </h1>
      <p className="mt-5 max-w-xl text-[17px] font-medium leading-[1.5] text-soft">
        Schichten starten, Rundgänge dokumentieren, Aufgaben abhaken —
        Zeiten, Berichte und Stundenzettel entstehen von selbst.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/register"
          className="rounded-full bg-primary px-8 py-3.5 text-[15.5px] font-semibold text-white transition hover:bg-primary/85"
        >
          Kostenlos starten
        </Link>
        <Link
          href="#demo"
          className="rounded-full bg-fill px-8 py-3.5 text-[15.5px] font-semibold transition hover:bg-line"
        >
          Demo ausprobieren
        </Link>
      </div>
      {/* Menschen-Kreise im Hero (Stefan, 15:37 Uhr): echte Porträts
          als Kreis-Cluster, ehrlich als Symbolbilder benannt
          (Credits: public/kugel/CREDITS.md). */}
      <div className="mt-7 flex flex-col items-center gap-2">
        <div className="flex -space-x-2.5">
          {["p03", "p07", "p11", "p15", "p19"].map((p) => (
            <img
              key={p}
              src={`/kugel/${p}.webp`}
              alt=""
              width={38}
              height={38}
              loading="lazy"
              className="h-[38px] w-[38px] rounded-full object-cover ring-2 ring-paper"
            />
          ))}
        </div>
        <p className="text-[12.5px] font-semibold text-faint">
          Für Teams, die jeden Tag draußen arbeiten · Symbolbilder
        </p>
      </div>
      <p className="mt-3 text-[13px] font-medium text-faint">
        Kostenlos · Keine Kreditkarte · Direkt im Browser
      </p>
    </div>
  );
}
