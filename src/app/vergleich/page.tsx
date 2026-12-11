import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, UpdateChip, siteScopeClass } from "@/components/SiteChrome";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Schifta statt PlanD — der Vergleich — ${BRAND.name}`,
  description:
    "Schifta oder PlanD? Preis, Start, Bedienung und Branchen im sachlichen Vergleich: kostenlos starten statt Preis nur auf Anfrage, ohne Demo-Gespräch, für jeden Beruf.",
  alternates: { canonical: "/vergleich" },
  openGraph: {
    type: "website",
    url: "/vergleich",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Schifta statt PlanD — ${BRAND.name}`,
    description:
      "Gleiche Arbeit, weniger Verwaltung: der ehrliche Vergleich zwischen Schifta und PlanD.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

/**
 * Sachlicher Vergleich. PlanD-Spalte: nur, was pland.app selbst zeigt
 * (Funktionen Einsatzplanung/Zeiterfassung/Lohnabrechnung/Rechnung,
 * KI-Assistentin Paula, Branchen nur Gebäudedienste, Vertrieb per
 * „Demo buchen"); einen Preis veröffentlicht PlanD nicht — es gibt
 * nur individuelle Angebote nach der Demo (geprüft 11.12.2026).
 * Schifta-Spalte: nur der echte Stand — Team-Preise sind
 * nicht festgelegt, der Lohn-Export geht erst mit dem nächsten
 * Update live. Beides wird offen gesagt statt geschönt.
 */
const rows: { label: string; pland: string; schifta: string; chip?: boolean }[] = [
  {
    label: "Preis",
    pland: "Preis nur auf Anfrage (nach Demo)",
    schifta:
      "Kostenlos starten. Die Team-Preise sind noch nicht festgelegt — sie werden hier offen stehen, sobald sie gelten.",
  },
  {
    label: "Start",
    pland: "Demo buchen, dann Verkaufsgespräch",
    schifta: "Sofort loslegen: registrieren, Firma anlegen, erster Einsatz läuft — ganz ohne Demo.",
  },
  {
    label: "Bedienung",
    pland: "Umfangreiche Branchensuite für Gebäudedienstleister",
    schifta: "Fast ohne Text gebaut: ein Tipp zum Stempeln — in Minuten startklar, ohne Schulung.",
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
      "Foto-Berichte aus den Rundgängen — und deine Auftraggeber sehen ihre Objekte und kontrollieren selbst mit.",
  },
  {
    label: "Lohn",
    pland: "Lohnabrechnung mit Export ans Lohnbüro",
    schifta: "Lohn-Export mit Zuschlägen fürs Lohnbüro — fertig gebaut.",
    chip: true,
  },
  {
    label: "KI-Hilfe",
    pland: "Assistentin Paula: bearbeitet Anfragen und E-Mails, plant, bereitet Angebote vor",
    schifta:
      "KI-Eingabefeld: einfach hinschreiben, was passieren soll — Schifta legt Einsätze und Aufgaben zur Bestätigung vor.",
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

      <section className="pt-14 sm:pt-20">
        <h1 className="max-w-4xl text-[40px] font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
          Schifta statt PlanD.
        </h1>
        <p className="mt-6 max-w-xl text-[17px] leading-[1.55] text-soft">
          Gleiche Arbeit. Weniger Verwaltung. Der Vergleich — ohne Kleingedrucktes.
        </p>
      </section>

      {/* Vergleichstabelle */}
      <section className="mt-14 sm:mt-20">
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
              {r.chip ? (
                <span className="mt-2 inline-block">
                  <UpdateChip />
                </span>
              ) : null}
            </div>
          </div>
        ))}
        <p className="mt-8 max-w-3xl text-[13px] leading-[1.6] text-faint">
          Alle Angaben zu PlanD nach der öffentlichen Website pland.app (Funktionen, Branchen und
          Vertriebsweg); einen Preis veröffentlicht PlanD nicht (nur auf Anfrage nach Demo) — Stand Dezember 2026. Schifta und PlanD
          sind zwei unabhängige Produkte; diese Seite ist der Vergleich aus Schifta-Sicht, mit
          offen benannten Grenzen.
        </p>
      </section>

      <CtaBand
        title="Erst testen. Dann entscheiden."
        text="Schifta startet kostenlos im Browser — dein erster Putzplan steht in wenigen Minuten."
      />
      <SiteFooter />
    </main>
    </div>
  );
}
