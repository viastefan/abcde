import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { PLAND_SCHAETZUNG, TEAM_PREIS_EUR_PRO_PERSON, ULTRA_PREIS_EUR_PRO_PERSON } from "@/lib/tarif";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Schifta vs. PlanD — der Vergleich — ${BRAND.name}`,
  description:
    "Schifta oder PlanD? Preis, Start, Bedienung und Branchen im sachlichen Vergleich: kostenlos starten und Preis offen —, KI inklusive..",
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
 * Sachlicher Vergleich (§ 6 UWG: wahr, überprüfbar, nicht irreführend),
 * Stand siehe PLAND_SCHAETZUNG.stand. PlanD veröffentlicht keine Preise;
 * die Preis-Zeile ist eine gekennzeichnete Schätzung aus lib/tarif.ts
 * (Quelle dort). Wo PlanD öffentlich nichts sagt, steht „keine
 * öffentliche Angabe" — nie eine Vermutung. Schifta-Zeilen nur, was im
 * Produkt gebaut ist; die fehlende automatische Datenübernahme steht offen da.
 */
const rows: { label: string; schifta: string; pland: string }[] = [
  {
    label: "Preis",
    schifta: `Offen: ${TEAM_PREIS_EUR_PRO_PERSON} € je Mitarbeiter (Plus), ${ULTRA_PREIS_EUR_PRO_PERSON} € (Ultra)`,
    pland: `Nur nach Demo, geschätzt rund ${PLAND_SCHAETZUNG.eurProMitarbeiter} € je Mitarbeiter*`,
  },
  {
    label: "KI",
    schifta: "Inklusive in Plus und Ultra",
    pland: `Assistentin Paula ab ${PLAND_SCHAETZUNG.kiAddonEur} € im Monat extra`,
  },
  {
    label: "Start",
    schifta: "Sofort selbst, kostenlos",
    pland: "Demo buchen, dann Angebot",
  },
  {
    label: "Einteilung",
    schifta: "Ultra teilt aus Verfügbarkeiten selbst ein und schiebt Ersatz nach",
    pland: "Keine öffentliche Angabe",
  },
  {
    label: "Protokoll",
    schifta: "Prüfsummen-Kette, jede spätere Änderung nachweisbar",
    pland: "Digitale Arbeitsscheine und Nachweise je Einsatz",
  },
  {
    label: "Standort",
    schifta: "Nur beim Schichtstart",
    pland: "Keine öffentliche Angabe",
  },
  {
    label: "Kunde",
    schifta: "Eigene Kunden-Rolle, sieht seine Objekte und kontrolliert mit",
    pland: "Nachweise je Einsatz",
  },
  {
    label: "Eigene KI",
    schifta: "Claude, ChatGPT oder Muse über MCP verbinden",
    pland: "Keine öffentliche Angabe",
  },
  {
    label: "Wechsel",
    schifta: "Wechsel-Check von Hand, kostenlos. Ein automatischer Import fehlt noch.",
    pland: "—",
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
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <PageHero
        title="Schifta und PlanD im Vergleich."
        text="Sachlich, mit Quelle und Datum. Wo PlanD öffentlich nichts sagt, steht das so da."
      />

      <section className="mt-14 sm:mt-20">
        <div className="site-keep overflow-x-auto rounded-card bg-fill p-2 sm:p-4">
          <table className="w-full min-w-[620px] border-separate border-spacing-0 text-left">
            <thead>
              <tr>
                {["", "Schifta", "PlanD"].map((h) => (
                  <th key={h || "m"} className="px-4 pb-3 pt-3 text-[18px] font-extrabold tracking-[-0.01em]">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.label} className={i % 2 === 0 ? "bg-paper" : ""}>
                  <td className="rounded-l-2xl px-4 py-4 align-top text-[17px] font-bold">{r.label}</td>
                  <td className="px-4 py-4 align-top text-[17px] font-semibold leading-[1.4]">{r.schifta}</td>
                  <td className="rounded-r-2xl px-4 py-4 align-top text-[17px] font-semibold leading-[1.4] text-soft">{r.pland}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="site-t px-4 pb-3 pt-5">
            Stand {PLAND_SCHAETZUNG.stand}, nach der öffentlichen Website pland.app. * Geschätzt, PlanD nennt keine Preise.
            Quelle: {PLAND_SCHAETZUNG.quelle}. Beide sind unabhängige Produkte; dies ist der Vergleich aus Schifta-Sicht.
          </p>
        </div>
      </section>

      {/* FÄLSCHUNGSSICHER — der stärkste Abschnitt der Seite:
          Riesen-Headline, Hash-Kette als Grafik, daneben der
          Produkt-Loop. Seit 12.12.2026 (17:10 Uhr) ohne dunkle
          Bühne — Abschnitt folgt dem Theme-Grund. */}
      <section className="relative mt-16 sm:mt-24">
        <div className="relative">
        <h2 className="max-w-3xl">Änderungen bleiben sichtbar.</h2>
        <div className="mt-6">
          <p className="max-w-2xl text-soft">
              Jeder Eintrag trägt eine Prüfsumme, die sich aus dem vorherigen Eintrag ableitet.
              Wer später etwas verändert, bricht die Kette — und genau das steht dann im Protokoll,
              auf jedem Bericht, für dich und deine Kunden prüfbar.
            </p>
        </div>
        <p className="mt-8">
          <Link href="/sicherheit" className="site-link text-[18px] font-bold">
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
