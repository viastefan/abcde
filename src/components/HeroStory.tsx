"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import AppShowcase from "@/components/AppShowcase";
import SiteHeroSpot from "@/components/SiteHeroSpot";
import { PhoneShot } from "@/components/SiteChrome";

/**
 * Hero als Bühne + Scroll-Story (Linear-Muster + Stefans Scroll-
 * Erweiterung, 11.12.2026): Die Seite außen ist hell, der Hero eine
 * große abgerundete Bühne mit Abstand zu den Rändern. Beim Scrollen
 * wächst die Bühne auf volle Breite (Ecken werden gerade) und die
 * Stufen wechseln synchron Hintergrund, Text und App-Screen:
 *   1 · Weiß        — Zeiterfassung ohne Zettelwirtschaft (Fenster)
 *   2 · Blau-Weich  — Jeder Einsatz. Klar geregelt. (Aufgaben)
 *   3 · Violett-Weich — Frag einfach. Die KI macht den Rest. (Chat)
 *   4 · Dunkel      — Alles im Blick. Überall. (Admin-Heute)
 * Nur transform/opacity/clip-path werden animiert. Reduced Motion
 * (und kein JS): Die Stufen stehen ruhig untereinander, kein Pinning.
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
  },
  {
    kicker: "KI-Chat",
    title: "Frag einfach. Die KI macht den Rest.",
    text: "Hinschreiben statt klicken: Die KI plant, trägt ein und legt dir alles zur Bestätigung vor.",
    img: "/screens/chat.png",
    alt: "Schifta KI-Chat als aufziehbares Blatt über der App",
  },
  {
    kicker: "Überblick",
    title: "Alles im Blick. Überall.",
    text: "Wer arbeitet wo, was ist erledigt, was fehlt — live, für Inhaber und Teamleitung.",
    img: "/screens/admin-heute.png",
    alt: "Schifta Heute-Ansicht für Inhaber mit Team-Stand",
  },
];

function StageText({ idx, dark }: { idx: number; dark: boolean }) {
  const c = STAGE_CONTENT[idx];
  return (
    <div className={`max-w-xl ${dark ? "text-paper" : "text-ink"}`}>
      <p className={`text-[13px] font-bold uppercase tracking-wide ${dark ? "text-paper/60" : "text-primary"}`}>
        {c.kicker}
      </p>
      <h2 className="mt-3 text-4xl font-bold leading-[1.04] tracking-tight sm:text-6xl">{c.title}</h2>
      <p className={`mt-4 max-w-md text-[16.5px] leading-[1.55] ${dark ? "text-paper/70" : "text-soft"}`}>
        {c.text}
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

  /* ── Statische Fassung (Reduced Motion / vor dem Mount): Stufen
        stehen ruhig untereinander — der Hero eingerahmt, der Rest offen. */
  if (!fx) {
    return (
      <>
        <section className="mt-4 overflow-hidden rounded-[28px] bg-paper px-5 pb-10 pt-12 ring-1 ring-line sm:px-8 sm:pt-16">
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
            <StageText idx={i} dark={STAGES[i + 1].dark} />
            <div className="mx-auto w-full max-w-[280px]">
              <PhoneShot src={c.img} alt={c.alt} />
            </div>
          </section>
        ))}
      </>
    );
  }

  /* ── Scroll-Fassung: eingerahmte Bühne, die auf volle Breite wächst. */
  const sf = p * (STAGES.length - 1); // 0..3 Stufen-Float
  const expand = Math.min(1, p / 0.1); // erste 10 %: Rahmen läuft an den Rand
  const side = Math.round((1 - expand) * 20);
  const radius = Math.round((1 - expand) * 28);
  const active = Math.round(sf);

  return (
    <div ref={trackRef} className="relative" style={{ height: "360vh" }}>
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <div
          className="absolute inset-0"
          style={{ clipPath: `inset(0px ${side}px round ${radius}px)` }}
        >
          {STAGES.map((s, i) => (
            <div
              key={i}
              aria-hidden
              className="absolute inset-0"
              style={{ backgroundColor: s.bg, opacity: Math.max(0, 1 - Math.abs(sf - i)) }}
            />
          ))}
          <div className="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col px-5 pb-8 pt-24 sm:px-8 lg:px-10">
            {/* Stufe 1: Hero */}
            <div
              className="flex min-h-0 flex-1 flex-col"
              style={{
                opacity: Math.max(0, 1 - Math.abs(sf)),
                transform: `translateY(${Math.min(0, -sf) * 26}px)`,
                pointerEvents: active === 0 ? "auto" : "none",
                visibility: Math.abs(sf) > 1 ? "hidden" : "visible",
              }}
            >
              <HeroHeadline />
              <div className="mt-8 min-h-0 flex-1">
                <AppShowcase />
              </div>
            </div>
            {/* Stufen 2–4 */}
            {STAGE_CONTENT.map((c, i) => {
              const stageIdx = i + 1;
              const w = Math.max(0, 1 - Math.abs(sf - stageIdx));
              return (
                <div
                  key={c.kicker}
                  className="absolute inset-0 flex items-center px-5 pt-20 sm:px-8 lg:px-10"
                  style={{
                    opacity: w,
                    transform: `translateY(${(sf - stageIdx) * -22}px)`,
                    pointerEvents: active === stageIdx ? "auto" : "none",
                    visibility: w <= 0.01 ? "hidden" : "visible",
                  }}
                >
                  <div className="mx-auto grid w-full max-w-6xl items-center gap-8 md:grid-cols-2">
                    <StageText idx={i} dark={STAGES[stageIdx].dark} />
                    <div
                      className="mx-auto w-full max-w-[270px] sm:max-w-[300px]"
                      style={{ transform: `scale(${0.94 + w * 0.06})` }}
                    >
                      <PhoneShot src={c.img} alt={c.alt} />
                    </div>
                  </div>
                </div>
              );
            })}
            {/* Stufen-Punkte */}
            <div className="pointer-events-none absolute right-5 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2 sm:right-8" aria-hidden>
              {STAGES.map((_, i) => (
                <span
                  key={i}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    active === i
                      ? STAGES[active].dark
                        ? "h-6 bg-paper"
                        : "h-6 bg-ink"
                      : STAGES[active].dark
                        ? "bg-paper/35"
                        : "bg-ink/20"
                  } w-2`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function HeroHeadline() {
  return (
    <>
      <SiteHeroSpot />
      <h1 className="mt-7 max-w-4xl text-[40px] font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
        <span className="block">Zeiterfassung</span>
        <span className="block">ohne</span>
        <span className="block">Zettelwirtschaft.</span>
      </h1>
      <p className="mt-5 max-w-xl text-[16.5px] leading-[1.55] text-soft">
        Schicht starten, Aufgaben abhaken, Zeiten im Blick — Schifta läuft im Browser, ganz ohne
        Zettel und ohne Download.
      </p>
      <div className="mt-7 flex flex-wrap items-center gap-3">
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
      <p className="mt-4 text-[13px] font-medium text-faint">
        Kostenlos · Keine Kreditkarte · Direkt im Browser
      </p>
    </>
  );
}
