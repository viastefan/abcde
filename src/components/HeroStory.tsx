"use client";

import { useState } from "react";
import Link from "next/link";
import AppShowcase from "@/components/AppShowcase";
import { PhoneShot } from "@/components/SiteChrome";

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
      <div className="relative aspect-[4/3] overflow-hidden rounded-[26px] shadow-2xl ring-1 ring-white/15">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/photos/hand-phone.jpg"
          alt="Hand hält ein Smartphone, auf dem die Schifta-App läuft"
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
      <p className="mt-3 text-center text-[12.5px] font-medium text-paperfix/55">
        Echte Hand, echte App — Schifta auf dem Handy deines Teams.
      </p>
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
        Wer arbeitet wo, was ist erledigt, was fehlt — live in deiner Hand, für Inhaber und
        Teamleitung.
      </p>
    </div>
  );
}

export default function HeroStory() {
  return (
    <>
      <section className="relative overflow-hidden rounded-[28px] bg-white px-5 pb-10 pt-12 ring-1 ring-line sm:px-8 sm:pt-16">
        <HeroHeadline />
        <div className="relative mt-10">
          <AppShowcase />
          <FloatingCards />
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
          <figure className={`${c.anim} w-44 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.img} alt="" className="h-20 w-full object-cover" loading="lazy" />
            <figcaption className="px-3 py-2 text-[12px] font-bold leading-tight text-inkfix">{c.label}</figcaption>
          </figure>
        </div>
      ))}
      <div className="absolute bottom-4 right-8">
        <figure className="animate-floaty-slow pointer-events-auto w-[168px] overflow-hidden rounded-2xl bg-inkfix shadow-card ring-1 ring-inkfix/20">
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

function HeroPrompt() {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-9 w-full max-w-2xl text-left">
      <div className="overflow-hidden rounded-[22px] bg-inkfix text-paperfix shadow-card">
        <div className="flex items-center justify-between gap-3 px-5 pt-4">
          <p className="flex items-center gap-2.5 text-[13px] font-bold">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/connectors/claude-glyph.png" alt="Claude" width={20} height={20} className="h-5 w-5" />
            Oder lass deine KI alles einrichten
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
            className="shrink-0 rounded-full bg-white/10 px-4 py-1.5 text-[12.5px] font-bold text-paperfix ring-1 ring-white/20 transition hover:bg-white/20"
          >
            {copied ? "Kopiert ✓" : "Prompt kopieren"}
          </button>
        </div>
        <pre className="max-h-[168px] overflow-hidden whitespace-pre-wrap px-5 pb-5 pt-3 font-sans text-[12.5px] font-medium leading-[1.55] text-paperfix/75 [mask-image:linear-gradient(to_bottom,black_62%,transparent)]">
          {HERO_PROMPT}
        </pre>
      </div>
      <p className="mt-2.5 text-center text-[12.5px] font-semibold text-[#67635c]">
        Einfügen bei Claude, ChatGPT oder Cursor — die KI führt dich durch Anmeldung &amp; Verknüpfung.
      </p>
    </div>
  );
}

function HeroHeadline() {
  return (
    <div className="flex flex-col items-center text-center">
      {/* H1 (Stefan, 15:41 + 16:03 Uhr): direktes Angebots-Statement,
          auf Reinigung gelenkt, zentriert, am Desktop zwei Zeilen.
          Farbe FIX inkfix — in beiden Modi voll kontrastiert. */}
      <h1 className="max-w-3xl text-[40px] font-bold leading-[1.02] tracking-[-0.015em] text-inkfix sm:text-6xl lg:text-[64px]">
        {/* Liquid-Glass-Wort-Reveal (16:06 Uhr): Wörter fließen
            nacheinander weich ein; der Endzustand ist immer die
            volle Farbe (animation-fill-mode both auf das Ziel). */}
        <span className="word-in" style={{ animationDelay: "0ms" }}>Zeiterfassung</span>{" "}
        <span className="word-in" style={{ animationDelay: "110ms" }}>für</span>
        <br className="hidden md:block" />{" "}
        <span className="word-in" style={{ animationDelay: "220ms" }}>Reinigungsteams.</span>
      </h1>
      <p className="mt-5 max-w-xl text-[17px] font-medium leading-[1.5] text-[#5d594f]">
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
          className="rounded-full bg-fill px-8 py-3.5 text-[15.5px] font-semibold text-inkfix transition hover:bg-line"
        >
          Demo ausprobieren
        </Link>
      </div>
      <HeroPrompt />
      {/* Menschen-Kreise im Hero (15:37 Uhr): echte Porträts als
          Kreis-Cluster, ehrlich als Symbolbilder benannt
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
              className="h-[38px] w-[38px] rounded-full object-cover ring-2 ring-white"
            />
          ))}
        </div>
        <p className="text-[12.5px] font-semibold text-[#67635c]">
          Für Teams, die jeden Tag draußen arbeiten
        </p>
      </div>
      <p className="mt-3 text-[13px] font-medium text-[#67635c]">
        Kostenlos · Keine Kreditkarte · Direkt im Browser
      </p>
    </div>
  );
}
