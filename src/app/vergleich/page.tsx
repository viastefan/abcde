import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Schifta statt PlanD — der Vergleich — ${BRAND.name}`,
  description:
    "Schifta oder PlanD? Preis, Start, Bedienung und Branchen im sachlichen Vergleich: kostenlos starten und Preis offen — statt Preis nur auf Anfrage nach einer Demo. Mendato startet bei 99 € im Monat.",
  alternates: { canonical: "/vergleich" },
  openGraph: {
    type: "website",
    url: "/vergleich",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Schifta statt PlanD — ${BRAND.name}`,
    description:
      "Gleiche Arbeit, weniger Verwaltung: der ehrliche Vergleich zwischen Schifta, PlanD und Mendato.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

/**
 * Sachlicher Vergleich (§ 6 UWG: wahr, überprüfbar, nicht irreführend).
 * PlanD veröffentlicht KEINE Preise — der Preis wird nur auf Anfrage
 * nach einer Demo genannt (pland.app, geprüft Dezember 2026). Eine
 * früher kursierende Zahl (78 €/Monat) ist unbestätigt und wird
 * NICHT verwendet. Mendato veröffentlicht Pakete ab 99 €/Monat
 * (bis 15 Reinigungskräfte). Schifta-Spalte: nur der echte Stand —
 * Team-Preise sind noch nicht festgelegt und werden offen gezeigt.
 */
const priceCards = [
  {
    name: "Schifta",
    price: "Kostenlos starten",
    text: "Direkt selbst einrichten, ohne Gespräch. Die Team-Preise werden hier offen stehen, sobald sie gelten.",
    strong: true,
  },
  {
    name: "PlanD",
    price: "Preis nur auf Anfrage",
    text: "PlanD veröffentlicht keine Preise — du erfährst ihn erst nach einer Demo, pro Mitarbeiter, mit Jahresvertrag.",
    strong: false,
  },
  {
    name: "Mendato",
    price: "Pakete ab 99 € im Monat",
    text: "Veröffentlichte Pakete für Reinigungsbetriebe — das Einstiegspaket gilt für bis zu 15 Kräfte.",
    strong: false,
  },
];

const rows: { label: string; pland: string; schifta: string }[] = [
  {
    label: "Start",
    pland: "Demo buchen, dann Verkaufsgespräch",
    schifta: "Sofort loslegen: registrieren, Firma anlegen, erster Einsatz läuft — ganz ohne Demo.",
  },
  {
    label: "Bedienung",
    pland: "Umfangreiche Branchensuite für Gebäudedienstleister",
    schifta: "Fast ohne Text gebaut: ein Tipp zum Schichtstart — in Minuten startklar, ohne Schulung.",
  },
  {
    label: "Branchen",
    pland: "Nur Gebäudedienste: Reinigung, Hausmeister, Gartenbau, Hausverwaltung",
    schifta: "Jeder Beruf. Reinigung ist der Schwerpunkt — Handwerk, Pflege, Bau und mehr laufen im selben System.",
  },
  {
    label: "Nachweis beim Kunden",
    pland: "Digitale Arbeitsscheine und Nachweise je Einsatz",
    schifta:
      "Foto-Berichte aus den Rundgängen, jeder Bericht mit Prüf-ID — und deine Auftraggeber sehen ihre Objekte und kontrollieren selbst mit.",
  },
  {
    label: "Lohn",
    pland: "Lohnabrechnung mit Export ans Lohnbüro",
    schifta: "Lohn-Export mit Zuschlägen — als Vorbereitung fürs Lohnbüro, ehrlich so benannt.",
  },
  {
    label: "KI-Hilfe",
    pland: "Assistentin Paula: bearbeitet Anfragen und E-Mails, plant, bereitet Angebote vor",
    schifta:
      "Eingebauter Assistent per Sprache und Text — oder du verbindest deine eigene KI (Claude, ChatGPT, Muse) per MCP mit deinen Firmendaten.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/vergleich`,
  name: `Schifta statt PlanD — ${BRAND.name}`,
  url: `${SITE_URL}/vergleich`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

export default function VergleichPage() {
  return (
    <div className={siteScopeClass}>
    <main className="mx-auto w-full max-w-6xl px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <PageHero
        title="Schifta statt PlanD."
        text="Gleiche Arbeit. Weniger Verwaltung. Der Vergleich — ohne Kleingedrucktes und ohne erfundene Zahlen."
      />

      {/* Preise im Kontext */}
      <section className="mt-14 sm:mt-20">
        <div className="grid gap-4 md:grid-cols-3">
          {priceCards.map((c) => (
            <article
              key={c.name}
              className={
                c.strong ? "rounded-card bg-primary-faint p-8" : "rounded-card p-8 ring-1 ring-line"
              }
            >
              <h2 className="text-section font-bold tracking-tight">{c.name}</h2>
              <p className="mt-3 text-2xl font-bold leading-[1.1] tracking-tight">{c.price}</p>
              <p className="mt-3 text-[15px] leading-[1.55] text-soft">{c.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Vergleichstabelle Schifta / PlanD */}
      <section className="mt-16 sm:mt-24">
        <div className="hidden grid-cols-[180px_1fr_1fr] gap-x-8 border-b-2 border-ink pb-4 md:grid">
          <span />
          <span className="text-headline font-bold tracking-tight text-faint">PlanD</span>
          <span className="text-headline font-bold tracking-tight text-primary">Schifta</span>
        </div>
        {rows.map((r) => (
          <div
            key={r.label}
            className="grid gap-3 border-b border-divider py-7 md:grid-cols-[180px_1fr_1fr] md:gap-x-8"
          >
            <h2 className="text-[15px] font-bold uppercase tracking-wide text-ink">{r.label}</h2>
            <div>
              <p className="text-[12px] font-bold uppercase tracking-wide text-faint md:hidden">
                PlanD
              </p>
              <p className="mt-1 text-[15px] leading-[1.55] text-soft md:mt-0">{r.pland}</p>
            </div>
            <div>
              <p className="text-[12px] font-bold uppercase tracking-wide text-primary md:hidden">
                Schifta
              </p>
              <p className="mt-1 text-[15px] font-medium leading-[1.55] text-ink md:mt-0">
                {r.schifta}
              </p>
            </div>
          </div>
        ))}
        <p className="mt-8 max-w-3xl text-[13px] leading-[1.6] text-faint">
          Alle Angaben zu PlanD nach der öffentlichen Website pland.app (Funktionen, Branchen,
          Vertriebsweg und Preismodell „nur auf Anfrage") und zu Mendato nach dessen
          veröffentlichten Paketen — Stand Dezember 2026. Schifta, PlanD und Mendato sind
          unabhängige Produkte; diese Seite ist der Vergleich aus Schifta-Sicht, mit offen
          benannten Grenzen.
        </p>
      </section>

      <section className="mt-14 border-t border-divider pt-10">
        <p className="max-w-3xl text-headline font-bold tracking-tight">
          Jede Schicht fälschungssicher verkettet — Änderungen bleiben für immer sichtbar.
        </p>
        <p className="mt-2 max-w-3xl text-[15px] leading-[1.55] text-soft">
          Jede Schicht hängt in einer Prüfsummen-Kette: Wer später einen Eintrag verändert, bricht die
          Kette — und genau das ist im Protokoll nachweisbar.
        </p>
      </section>

      <CtaBand
        title="Erst testen. Dann entscheiden."
        text="Schifta startet kostenlos im Browser — dein erster Putzplan steht in wenigen Minuten."
      />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
