import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import HashChain from "@/components/HashChain";
import ProductLoop from "@/components/ProductLoop";
import { GarantieSiegel, Marker } from "@/components/Garantie";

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

      {/* Vergleichstabelle Schifta / PlanD — Karten statt Linien,
          alle Texte mit Gewicht + Kontrast (Lesbarkeits-Regel) */}
      <section className="mt-16 sm:mt-24">
        <div className="flex flex-col gap-3.5">
          {rows.map((r) => (
            <article key={r.label} className="rounded-card bg-white p-6 ring-1 ring-line sm:p-7">
              <h2 className="text-[13px] font-bold uppercase tracking-wide text-soft">{r.label}</h2>
              <div className="mt-3 grid gap-5 md:grid-cols-2 md:gap-8">
                <div>
                  <p className="text-[13px] font-bold text-soft">PlanD</p>
                  <p className="mt-1 text-[15.5px] font-medium leading-[1.55] text-soft">{r.pland}</p>
                </div>
                <div className="rounded-2xl bg-primary-faint p-4">
                  <p className="text-[13px] font-bold text-primary">Schifta</p>
                  <p className="mt-1 text-[15.5px] font-semibold leading-[1.55] text-ink">{r.schifta}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
        <p className="mt-8 max-w-3xl text-[13.5px] font-medium leading-[1.6] text-soft">
          Alle Angaben zu PlanD nach der öffentlichen Website pland.app (Funktionen, Branchen,
          Vertriebsweg und Preismodell „nur auf Anfrage") und zu Mendato nach dessen
          veröffentlichten Paketen — Stand Dezember 2026. Schifta, PlanD und Mendato sind
          unabhängige Produkte; diese Seite ist der Vergleich aus Schifta-Sicht, mit offen
          benannten Grenzen.
        </p>
      </section>

      {/* FÄLSCHUNGSSICHER — der stärkste Abschnitt der Seite:
          dunkle Bühne, Riesen-Headline, Hash-Kette als Grafik,
          daneben der Produkt-Loop. */}
      <section className="relative mt-16 overflow-hidden rounded-card bg-ink p-8 text-paper sm:mt-24 sm:p-12">
        <GarantieSiegel tone="light" className="pointer-events-none absolute -right-16 -top-10 w-[340px] rotate-12 sm:w-[420px]" />
        <div className="relative">
        <p className="text-[13px] font-bold uppercase tracking-wide text-paper/60">Das Schifta-Protokoll</p>
        <h2 className="mt-4 text-[44px] font-bold leading-[0.98] tracking-tight sm:text-7xl">
          FÄLSCHUNGS-
          <br />
          SICHER.
        </h2>
        <div className="mt-8 grid items-start gap-10 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <p className="max-w-xl text-[19px] font-semibold leading-[1.5] tracking-tight sm:text-[21px]">
              Unsere Garantie: Dein Arbeitsprotokoll ist fälschungssicher —{" "}
              <Marker>jede nachträgliche Änderung bleibt für immer sichtbar.</Marker>
            </p>
            <p className="mt-4 max-w-xl text-[15.5px] font-medium leading-[1.6] text-paper/70">
              Jeder Eintrag trägt eine Prüfsumme, die sich aus dem vorherigen Eintrag ableitet.
              Wer später etwas verändert, bricht die Kette — und genau das steht dann im Protokoll,
              auf jedem Bericht, für dich und deine Kunden prüfbar.
            </p>
            <div className="mt-8">
              <HashChain />
            </div>
          </div>
          <ProductLoop />
        </div>
        <p className="mt-10">
          <Link href="/sicherheit" className="text-[15px] font-semibold text-paper underline decoration-paper/40 underline-offset-8 transition hover:decoration-paper">
            Die Garantie im Wortlaut — § 1 bis § 4 →
          </Link>
        </p>
        </div>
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
