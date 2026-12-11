"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import AppShowcase from "@/components/AppShowcase";
import { PhoneShot } from "@/components/SiteChrome";

/**
 * Erster Container der Startseite (Stefan, 11.12.2026, 18:40 Uhr —
 * wie forma.si.de): Er startet eingerückt mit runden Ecken und wird
 * beim Scrollen GANZ BREIT — die Seitenfläche übernimmt seine Farbe
 * (Lightmode hell, Darkmode dunkel, weil Grund + Container über
 * dieselben Modus-Tokens laufen). Darunter gibt es keine Container
 * mehr: alle weiteren Abschnitte laufen auf dem reinen Seiten-Grund
 * bzw. als volle Farbflächen.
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
    <>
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
      {/* Ausblenden statt harter Kante (Stefan, 19:30 Uhr): Der
          Container läuft nach unten NICHT weiter — ein weicher
          Farbverlauf von der Container-Fläche ins Transparente
          über dem folgenden Abschnitt. */}
      <div
        aria-hidden
        className="pointer-events-none relative z-10 -mb-16 h-16 bg-gradient-to-b from-paper to-transparent"
      />
    </>
  );
}

/**
 * Hero-Bühne — STATISCH (Klarstellung Stefan, 11.12.2026, 16:42 Uhr):
 * Es gibt KEINEN Scroll-Effekt auf der Website — weder mobil noch
 * Desktop — außer im KI-Abschnitt (dort wechseln Karten/Text nach dem
 * Claude-Muster). Der Hero und alle übrigen Abschnitte bleiben ruhig:
 * Headline, App-Bühne, darunter die Stufen als normale Abschnitte.
 * Farben der Bühnen sind feste Werte + fixe Tokens (inkfix/paperfix),
 * damit in beiden Modi alles voll kontrastiert (Bug-Fix 16:41 Uhr).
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
    text: "Bereiche als Tags. Fortschritt auf einen Blick.",
    img: "/screens/aufgaben.png",
    alt: "Schifta Aufgaben-Ansicht mit Bereichen und Fortschritt",
    side: "right" as const,
  },
  {
    kicker: "KI-Chat",
    title: "Frag einfach. Die KI macht den Rest.",
    text: "Hinschreiben statt klicken. Die KI legt dir alles zur Bestätigung vor.",
    img: "/screens/chat.png",
    alt: "Schifta KI-Chat als aufziehbares Blatt über der App",
    side: "left" as const,
  },
];

function StageText({ idx, dark }: { idx: number; dark: boolean }) {
  const c = STAGE_CONTENT[idx];
  return (
    <div className={`max-w-xl ${dark ? "text-paperfix" : "text-inkfix"}`}>
      <h2 className="text-4xl font-bold leading-[1.02] tracking-[-0.01em] sm:text-6xl">{c.title}</h2>
      <p className={`mt-4 max-w-md text-[16.5px] leading-[1.55] ${dark ? "text-paperfix/70" : "text-[#5d594f]"}`}>
        {c.text}
      </p>
    </div>
  );
}

/** Die App in einer echten Hand (Präzisierung Stefan, 16:44 Uhr):
    EIN Foto mit echtem Alltags-Hintergrund (Büro), natürlicher Griff
    statt Stock-Pose; der echte App-Screen ist perspektivisch exakt
    ins Display eingepasst (Compositing, Nachweis in
    /photos/HAND-CREDIT.md). */
function HandShot() {
  return (
    <div className="relative mx-auto w-full max-w-[520px]">
      <div className="relative aspect-[4/3] overflow-hidden rounded-[26px] shadow-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/photos/hand-phone.jpg"
          alt="Hand hält ein Smartphone, auf dem die Schifta-App läuft"
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
    </div>
  );
}

function HandStageText() {
  return (
    <div className="max-w-xl text-paperfix">
      <h2 className="text-4xl font-bold leading-[1.02] tracking-[-0.01em] sm:text-6xl">
        Alles im Blick. Überall.
      </h2>
      <p className="mt-4 max-w-md text-[16.5px] leading-[1.55] text-paperfix/70">
        Wer arbeitet wo. Was fehlt. Live in deiner Hand.
      </p>
    </div>
  );
}

export default function HeroStory() {
  return (
    <>
      <section className="relative overflow-hidden px-5 pb-10 pt-12 sm:px-8 sm:pt-16">
        <HeroHeadline />
        <div className="relative mt-10">
          <AppShowcase />
          <FloatingCards />
        </div>
      </section>
      {STAGE_CONTENT.map((c, i) => (
        <section
          key={c.kicker}
          className="grid items-center gap-8 px-5 py-12 sm:px-8 md:grid-cols-2"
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
        className="grid items-center gap-8 px-5 py-12 sm:px-8 md:grid-cols-2"
        style={{ backgroundColor: STAGES[3].bg }}
      >
        <HandStageText />
        <HandShot />
      </section>
    </>
  );
}

/**
 * Schwebende Anwendungs-Kärtchen + Mini-Video im Hero (claude.com-
 * Muster): kleine Use-Case-Karten mit Bild schweben mit sanfter
 * Eigenbewegung (CSS) um die Bühne; das kleine Erklär-Video sitzt als
 * Karte daneben. Nur ab xl — darunter bleibt der Hero ruhig. KEIN
 * Scroll-Bezug (Klarstellung 16:42 Uhr).
 */
function FloatingCards() {
  const cards = [
    { img: "/photos/team-einsatz-fenster.jpg", label: "Rundgang dokumentiert", cls: "right-8 top-2", anim: "animate-floaty" },
    { img: "/photos/reinigung-einsatz.jpg", label: "Team im Einsatz", cls: "left-8 top-40", anim: "animate-floaty-slow" },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 z-20 hidden xl:block" aria-hidden>
      {cards.map((c) => (
        <div key={c.label} className={`absolute ${c.cls}`}>
          <figure className={`${c.anim} w-44 overflow-hidden rounded-2xl shadow-card`} style={{ backgroundColor: "#ffffff" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.img} alt="" className="h-20 w-full object-cover" loading="lazy" />
            <figcaption className="px-3 py-2 text-[12px] font-bold leading-tight text-inkfix">{c.label}</figcaption>
          </figure>
        </div>
      ))}
      <div className="absolute bottom-4 right-8">
        <figure className="animate-floaty-slow pointer-events-auto w-[168px] overflow-hidden rounded-2xl bg-inkfix shadow-card">
          <video
            src="/media/loop/loop.mp4"
            poster="/media/loop/poster.jpg"
            autoPlay
            muted
            loop
            playsInline
            className="aspect-video w-full object-cover"
          />
          <figcaption className="px-3 py-2 text-[12px] font-bold leading-tight text-paperfix">
            Schifta in 16 Sekunden
          </figcaption>
        </figure>
      </div>
    </div>
  );
}

/** Der fertige Einrichtungs-Prompt (Stefan, 16:35 Uhr — „unser
 *  Vorteil"): Besucher kopieren ihn in Claude/Cursor & Co.; die KI
 *  führt durch Anmeldung + MCP-Verknüpfung. Aus dem ECHTEN Ablauf
 *  gebaut (Register-Route, Code-Login, Einstellungen → „Verbinde
 *  deine KI" → Token, echte MCP-Adresse) — nichts erfunden. */
const HERO_PROMPT = `Richte mir Schifta ein und verknüpfe es mit dir:

1. Öffne https://cleum.vercel.app/register und lege mit meiner E-Mail-Adresse ein Konto an. Ich bekomme einen Anmelde-Code per E-Mail — warte, bis ich ihn dir gebe, und trage ihn dann ein.
2. Gehe in der App zu Einstellungen → „Verbinde deine KI" und erstelle dort ein Token. Warte, bis ich dir das Token gebe — rate es nicht.
3. Trage in deiner MCP-Konfiguration diesen Server ein:
   URL: https://cleum.vercel.app/api/mcp
   Header: Authorization: Bearer <MEIN-TOKEN>
4. Rufe danach das Werkzeug schifta_team_list auf, damit wir sehen, dass die Verbindung steht.

Führe mich Schritt für Schritt und frag mich an jeder Stelle, statt etwas anzunehmen.`;

/** Zeilen, die der Mini-Prompt nacheinander tippt — der Ablauf, wie
 *  ihn die KI des Besuchers danach wirklich durchläuft. */
const PROMPT_LINES = [
  "Richte mir Schifta ein …",
  "Konto auf cleum.vercel.app anlegen …",
  "Token erstellen, MCP verbinden …",
  "schifta_team_list aufrufen — Verbindung steht ✓",
];

/**
 * Prompt-Block KLEIN + INTERAKTIV (Stefan, 11.12.2026, 18:37 Uhr):
 * Statt des statischen Textblocks eine kompakte Zeile, die den
 * Ablauf Zeile für Zeile tippt — so sieht man, wie der Prompt in
 * Claude/Cursor läuft. Kopieren bleibt (der volle Prompt geht in die
 * Zwischenablage). Farben als Modus-Paar (ink/paper) — in beiden
 * Modi kontrastiert.
 */
function HeroPrompt() {
  const [copied, setCopied] = useState(false);
  const [line, setLine] = useState(0);
  const [chars, setChars] = useState(0);

  useEffect(() => {
    const full = PROMPT_LINES[line];
    if (chars < full.length) {
      const t = setTimeout(() => setChars((c) => c + 1), 26);
      return () => clearTimeout(t);
    }
    const hold = setTimeout(() => {
      setChars(0);
      setLine((l) => (l + 1) % PROMPT_LINES.length);
    }, 1500);
    return () => clearTimeout(hold);
  }, [line, chars]);

  return (
    <div className="mt-8 flex w-full max-w-xl flex-wrap items-center gap-x-3 gap-y-2 rounded-[26px] bg-ink py-2 pl-4 pr-2 text-left text-paper shadow-card sm:flex-nowrap sm:rounded-full">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/connectors/claude-glyph.png" alt="Claude" width={20} height={20} className="h-5 w-5 shrink-0" />
      <p className="min-w-0 flex-1 truncate text-[13.5px] font-semibold" aria-label="Deine KI richtet Schifta ein">
        {PROMPT_LINES[line].slice(0, chars)}
        <span aria-hidden className="ml-0.5 inline-block h-[13px] w-[7px] animate-pulse rounded-[2px] bg-current align-[-2px] opacity-70" />
      </p>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(HERO_PROMPT);
            setCopied(true);
            setTimeout(() => setCopied(false), 2200);
          } catch {
            setCopied(false);
          }
        }}
        className="shrink-0 rounded-full bg-paper/15 px-4 py-2 text-[12.5px] font-bold transition hover:bg-paper/25"
      >
        {copied ? "Kopiert ✓" : "Prompt kopieren"}
      </button>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(HERO_PROMPT);
          } catch {
            /* Zwischenablage nicht verfügbar — der Prompt reist
               trotzdem über den Link mit. */
          }
          window.open(
            `https://claude.ai/new?q=${encodeURIComponent(HERO_PROMPT)}`,
            "_blank",
            "noopener,noreferrer",
          );
        }}
        className="btn-gradient shrink-0 rounded-full px-4 py-2 text-[12.5px] font-bold text-white transition hover:opacity-90"
      >
        In Claude öffnen
      </button>
    </div>
  );
}

/**
 * Erklär-Video im Hero (Stefan, 19:21 Uhr): kleines, rechteckiges
 * Video DIREKT unter den Hero-Buttons — Betriebs-/Arbeits-Szenen
 * (Loop-Film der App), mit Play-Knopf darin; Tippen spielt ab,
 * erneutes Tippen pausiert. Ruhig, ohne Autoplay-Ton.
 */
function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  return (
    <div className="relative mt-8 aspect-video w-full max-w-xl overflow-hidden rounded-[20px] bg-ink">
      <video
        ref={ref}
        src="/media/loop/loop.mp4"
        poster="/photos/reinigung-einsatz.jpg"
        muted
        loop
        playsInline
        preload="metadata"
        className="h-full w-full object-cover"
        onClick={() => {
          const v = ref.current;
          if (!v) return;
          if (v.paused) {
            void v.play();
            setPlaying(true);
          } else {
            v.pause();
            setPlaying(false);
          }
        }}
      />
      {!playing && (
        <button
          type="button"
          aria-label="Video abspielen"
          onClick={() => {
            void ref.current?.play();
            setPlaying(true);
          }}
          className="absolute inset-0 grid place-items-center bg-ink/25 transition hover:bg-ink/35"
        >
          <span className="grid h-14 w-14 place-items-center rounded-full bg-white/85 text-ink shadow-pop backdrop-blur-md transition hover:scale-105">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
          </span>
        </button>
      )}
    </div>
  );
}

function HeroHeadline() {
  return (
    <div className="flex flex-col items-start text-left">
      {/* H1 LINKSBÜNDIG wie forma.si.de (Stefan, 19:19 Uhr) —
          direktes Angebots-Statement, auf Reinigung gelenkt. */}
      <h1 className="max-w-3xl text-[38px] font-bold leading-[1.02] tracking-[-0.015em] text-ink sm:text-6xl lg:text-[64px]">
        {/* Liquid-Glass-Wort-Reveal (16:06 Uhr): Wörter fließen
            nacheinander weich ein; der Endzustand ist immer die
            volle Farbe (animation-fill-mode both auf das Ziel). */}
        <span className="word-in" style={{ animationDelay: "0ms" }}>Zeiterfassung</span>{" "}
        <span className="word-in" style={{ animationDelay: "110ms" }}>für</span>
        <br className="hidden md:block" />{" "}
        <span className="word-in" style={{ animationDelay: "220ms" }}>Reinigungsteams.</span>
      </h1>
      <p className="mt-4 max-w-md text-[16.5px] font-medium leading-[1.45] text-soft">
        Schicht starten. Rundgang dokumentieren. Fertig.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <Link
          href="/register"
          className="btn-gradient rounded-full px-7 py-3.5 text-[15.5px] font-semibold text-white transition hover:opacity-90"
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
      <HeroVideo />
      <HeroPrompt />
      {/* Menschen-Kreise im Hero (15:37 Uhr): echte Porträts als
          Kreis-Cluster (Credits: public/kugel/CREDITS.md). */}
      <div className="mt-7 flex -space-x-2.5">
        {["p03", "p07", "p11", "p15", "p19"].map((p) => (
          <img
            key={p}
            src={`/kugel/${p}.webp`}
            alt=""
            width={38}
            height={38}
            loading="lazy"
            className="h-[38px] w-[38px] rounded-full object-cover"
          />
        ))}
      </div>
    </div>
  );
}
