import Link from "next/link";
import { BRAND } from "@/lib/brand";
import HeroStory, { HeroGrow } from "@/components/HeroStory";
import SiteNav from "@/components/SiteNav";
import DemoPlay from "@/components/DemoPlay";
import ZoomShot from "@/components/ZoomShot";
import TeamKugel from "@/components/TeamKugel";
import ConnectorsBand from "@/components/ConnectorsBand";
import FinaleBand from "@/components/FinaleBand";
import Reveal from "@/components/Reveal";
import PriceBand from "@/components/PriceBand";
import SiteChat from "@/components/SiteChat";
import { SiteFooter, siteScopeClass } from "@/components/SiteChrome";

/**
 * Funktions-Blöcke im Pland-Rhythmus (Bündel 9, Erweiterung): je Block
 * ein echter App-Screen, EIN Satz, drei kurze Häkchen-Punkte, ein
 * „Mehr dazu"-Link. Aber besser als das Vorbild: echte Screens statt
 * gestellter Fotos, ein Bruchteil des Texts, unser Farb-System.
 * Nur Live-Funktionen (Bündel 2/3) — nichts aus 7/8 hier.
 */
const blocks = [
  {
    img: "/screens/kalender.png",
    tone: "bg-field",
    alt: "Schifta Monats-Kalender mit Team-Planung",
    kicker: "Planen",
    title: "Pläne, die sich selbst schreiben.",
    text: "Putzpläne je Objekt. Änderungen sofort auf jedem Handy.",
    points: ["Putzpläne je Objekt", "Monats-Kalender fürs Team", "Abwesenheiten in der App"],
  },
  {
    img: "/screens/pause.png",
    tone: "bg-secondary-soft",
    alt: "Schifta Arbeitsuhr mit laufender Pause",
    kicker: "Erfassen",
    title: "Ein Tipp. Zeit läuft.",
    text: "Zeiten, Pausen, Fahrten per Tipp — Stundenzettel von selbst.",
    points: ["Start mit Standort", "Pausen als eigene Zeile", "Stundenzettel automatisch"],
  },
  {
    img: "/screens/aufgaben.png",
    tone: "bg-primary-faint",
    alt: "Schifta Aufgaben-Ansicht mit Bereichs-Tags und Erklär-Text",
    kicker: "Aufgaben",
    title: "Jede Aufgabe erklärt sich selbst.",
    text: "Bereiche als Tags. Niemand muss raten.",
    points: ["Bereiche als Tags mit Icon", "„So läuft diese Aufgabe“ inklusive", "Abhaken mit Fortschritt"],
  },
  {
    img: "/screens/chat.png",
    tone: "bg-inkfix",
    alt: "Schifta Team-Chat",
    kicker: "Zusammenarbeiten",
    title: "Alles im Team. Eine App.",
    text: "Nachrichten, Formulare, Material — am selben Ort.",
    points: ["Team-Chat in der App", "Formulare ausfüllen & ansehen", "Material bestellen"],
  },
  {
    img: "/screens/admin-heute.png",
    tone: "bg-field",
    alt: "Schifta Betreiber-Heute-Ansicht",
    kicker: "Nachweisen & abrechnen",
    title: "Qualität, die der Kunde sieht.",
    text: "Foto-Berichte, Kontrollen, Rechnung per Tipp.",
    points: ["Rundgang mit Foto-Bericht", "Auftraggeber kontrollieren mit", "Rechnung aus den Zeiten"],
  },
];

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

/**
 * Sichtbarkeits-Prinzip (Bündel 4): Organization + WebSite +
 * SoftwareApplication als ein verknüpfter Graph. Nur Fakten, die die
 * Seite selbst hergibt — keine Preise (Team-Preise sind laut FAQ noch
 * nicht festgelegt), keine Bewertungen, keine Kundenzahlen.
 */
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icons/icon-512.png`,
      description: BRAND.description,
      founder: { "@type": "Person", name: "Stefan Dirnberger" },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      inLanguage: "de",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#app`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      description: BRAND.description,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      inLanguage: "de",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

function CheckPoint({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 text-[17px] font-medium">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-white">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 12.5l5 5L20 6.5" />
        </svg>
      </span>
      {children}
    </li>
  );
}

export default function Home() {
  return (
    <div className={siteScopeClass}>
    <main className="w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Kopf wie forma.si.de (Stefan, 18:36–18:37 Uhr): Info-Leiste
          (nur Startseite, in beiden Modi weiß) + Kopfzeile in VOLLER
          Breite ganz oben — nicht floating; beim Scrollen bleibt sie
          oben stehen und der Hero-Container rollt darunter weg.
          Rechts: „Anfragen"-Pille + Menü-Knopf; eingeloggt das runde
          Profilbild. */}
      <SiteNav infoBar />

      {/* Erster Container: startet eingerückt, wird beim Scrollen
          ganz breit und geht in den Seiten-Grund über (HeroGrow).
          Darunter keine Container mehr. */}
      <HeroGrow>
        <HeroStory />
      </HeroGrow>

      {/* Zweiter Abschnitt OHNE eigene Fläche (Stefan, 12.12.2026,
          14:30 Uhr): Team-Kugel + spielbare Demo laufen auf dem
          reinen Seiten-Grund (warmes Creme) wie alle folgenden
          Abschnitte — kein abgesetzter Block, keine Tönung. */}
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      {/* Team-Kugel: Menschen statt Stock-Icons (Symbolbilder,
          Unsplash — Nachweis in /kugel/CREDITS.md) */}
      <section className="pt-16 sm:pt-24">
        <h2 className="max-w-3xl text-4xl font-bold leading-[1.0] tracking-tight sm:text-6xl">
          Gebaut für Teams, die draußen arbeiten.
        </h2>
        <p className="mt-5 max-w-xl text-[17px] leading-[1.5] text-soft">
          Reinigung, Handwerk, Pflege, Bau — geplant, erfasst und abgerechnet in einer App.
        </p>
        <div className="mt-12 sm:mt-16">
          <TeamKugel />
        </div>
      </section>

        <DemoPlay />
      </div>

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      {/* Startseite = genau 6 Abschnitte (Stefan, Nr. 117; Schnitt
          12.12.2026): Hero, Teams+Demo, Funktionen, Konnektoren,
          Preise, Finale. Alles andere lebt auf Unterseiten:
          KI-Band + Spiel → /funktionen, Ablauf + Loslegen → /ablauf,
          Berufe → /berufe, Service → /kontakt, Garantie → /sicherheit,
          Blog → /blog, Fragen → /faq. */}
      {/* Funktions-Blöcke im Wechsel — das Struktur-Prinzip des Vorbilds */}
      <section id="funktionen" className="scroll-mt-28 py-12 sm:py-24">
        <h2 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
          Alles in einer App.
        </h2>
        <div className="mt-16 flex flex-col gap-8 sm:gap-10">
          {blocks.map((b, i) => (
            <Reveal key={b.kicker}>
              <article className="grid overflow-hidden md:grid-cols-2">
                <div
                  className={`flex items-end justify-center overflow-hidden px-8 pt-10 ${b.tone} ${
                    i % 2 ? "md:order-2" : ""
                  }`}
                >
                  <div className="w-full max-w-[230px] translate-y-8 transition duration-500 hover:translate-y-5 sm:max-w-[250px]">
                    <ZoomShot src={b.img} alt={b.alt} />
                  </div>
                </div>
                <div className="flex flex-col justify-center p-8 sm:p-12">
                  <h3 className="text-3xl font-bold leading-[1.08] tracking-tight sm:text-4xl">
                    {b.title}
                  </h3>
                  <p className="mt-3 max-w-md text-[17px] leading-[1.5] text-soft">{b.text}</p>
                  <ul className="mt-6 flex flex-col gap-3">
                    {b.points.map((p) => (
                      <CheckPoint key={p}>{p}</CheckPoint>
                    ))}
                  </ul>
                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <Link
                      href="/funktionen"
                      className="rounded-full bg-inkfix px-4 py-2 text-[14.5px] font-semibold text-paperfix transition hover:bg-inkfix/85"
                    >
                      Mehr dazu
                    </Link>
                    <Link
                      href="/register"
                      className="rounded-full px-4 py-2 text-[14.5px] font-semibold text-primary ring-1 ring-primary/35 transition hover:bg-primary-faint"
                    >
                      Kostenlos starten
                    </Link>
                  </div>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* KI-Konnektoren — eigene KI verbinden (Bündel 13, 11.12.2026) */}
      <ConnectorsBand />

      {/* Preis & Vergleich — nur belegte Fakten (11.12.2026) */}
      <PriceBand />

      {/* Abschluss: animierte IRIS-Bühne statt statischer CTA-Fläche
          (Stefan, 11.12.2026, 16:05 Uhr) */}
      <div className="py-16 sm:py-24">
        <FinaleBand />
      </div>

      {/* Fuß */}
      <SiteFooter />
      </div>
    </main>
    <SiteChat />
    </div>
  );
}
