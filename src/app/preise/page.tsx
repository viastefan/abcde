import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import PriceCalculator, { PriceCompareTable } from "@/components/PriceCalculator";
import {
  PLAND_SCHAETZUNG,
  STAFFEL_AB,
  TARIFE,
  TEAM_MINDEST_EUR,
  TEAM_PREIS_EUR_PRO_PERSON,
  ULTRA_MINDEST_EUR,
  ULTRA_PREIS_EUR_PRO_PERSON,
  monatspreis,
  preisLabelFuer,
  ULTRA_NEUKUNDEN_RABATT_PROZENT,
  euro,
  ultraAktionspreis,
} from "@/lib/tarif";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Preise — ${TEAM_PREIS_EUR_PRO_PERSON} € je Mitarbeiter, KI inklusive — ${BRAND.name}`,
  description: `Schifta startet kostenlos. Plus ${TEAM_PREIS_EUR_PRO_PERSON} € und Ultra ${ULTRA_PREIS_EUR_PRO_PERSON} € je Mitarbeiter im Monat, die KI inklusive, Ultra für Neukunden −20 %. Wer nur koordiniert, zählt nicht mit.`,
  alternates: { canonical: "/preise" },
  openGraph: {
    type: "website",
    url: "/preise",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Preise — ${BRAND.name}`,
    description: `${TEAM_PREIS_EUR_PRO_PERSON} € je Mitarbeiter im Monat. Die KI inklusive, der Preis offen.`,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/preise`,
  name: `Preise — ${BRAND.name}`,
  url: `${SITE_URL}/preise`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

/**
 * Preis-Seite (Anweisung „Preis pro Mitarbeiter", 13.12.2026). Alle Zahlen
 * kommen aus lib/tarif.ts. Aufbau: eine Zeile „KI inklusive", Rechner (die
 * eine Haupttaste), drei Tarife ohne eigene Tasten, Vergleich mit PlanD
 * als gekennzeichnete Schätzung.
 */
export default function PreisePage() {
  return (
    <div className={siteScopeClass}>
      <main className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <SiteHeader />

        <PageHero
          title={`${TEAM_PREIS_EUR_PRO_PERSON} € je Mitarbeiter. Die KI inklusive.`}
          text="Kostenlos starten, ohne Demo-Gespräch. Gezählt wird nur, wer im Einsatz arbeitet. Inhaber, Disposition und Kunden zählen nie."
        />

        <section className="mt-14 sm:mt-20">
          <PriceCalculator />
        </section>

        <section className="mt-20 grid gap-4 sm:mt-28 lg:grid-cols-3">
          {(["free", "team", "ultra"] as const).map((id) => (
            <article key={id} className="site-keep rounded-card bg-fill p-8 sm:p-10">
              <p className="site-h3">{id === "free" ? "Free" : `Schifta ${TARIFE[id].name}`}</p>
              {id === "ultra" && ULTRA_NEUKUNDEN_RABATT_PROZENT ? (
                <>
                  <p className="tg tg-green mt-4 inline-flex h-8 items-center rounded-full px-3 text-[14px] font-bold">
                    −{ULTRA_NEUKUNDEN_RABATT_PROZENT} % für Neukunden
                  </p>
                  <p className="mt-3 flex items-baseline gap-2.5">
                    <span className="text-[40px] font-extrabold leading-none tracking-[-0.04em]">{euro(ultraAktionspreis() ?? 0)}</span>
                    <span className="text-[20px] font-bold text-soft line-through decoration-2">{euro(ULTRA_PREIS_EUR_PRO_PERSON ?? 0)}</span>
                  </p>
                </>
              ) : (
                <p className="mt-4 text-[40px] font-extrabold leading-none tracking-[-0.04em]">
                  {id === "free" ? "0 €" : `${id === "ultra" ? ULTRA_PREIS_EUR_PRO_PERSON : TEAM_PREIS_EUR_PRO_PERSON} €`}
                </p>
              )}
              <p className="site-t mt-3">
                {id === "free"
                  ? TARIFE.free.claim
                  : id === "ultra" && ULTRA_NEUKUNDEN_RABATT_PROZENT
                    ? `je Mitarbeiter im Monat. Beim ersten Wechsel zu Ultra gesichert, auch nach der Aktion.`
                    : `${preisLabelFuer(id)}, mindestens ${id === "ultra" ? ULTRA_MINDEST_EUR : TEAM_MINDEST_EUR} €`}
              </p>
              <ul className="mt-8 flex flex-col gap-3">
                {TARIFE[id].features.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-[17px] font-semibold leading-[1.4]">
                    <span className="mt-[3px] flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-ink text-paper">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M4 12.5l5 5L20 6.5" />
                      </svg>
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>

        <section className="mt-20 sm:mt-28">
          <h2 className="max-w-3xl">Im Vergleich zu PlanD.</h2>
          <p className="mt-5 max-w-2xl text-soft">
            Bei 15 Mitarbeitern zahlst du {monatspreis("team", 15)} € für Plus oder {monatspreis("ultra", 15)} € für Ultra, mit KI.
            Bei PlanD kostet die KI-Assistentin ab {PLAND_SCHAETZUNG.kiAddonEur} € im Monat extra. Ab dem {STAFFEL_AB}.
            Mitarbeiter wird es günstiger.
          </p>
          <div className="mt-10">
            <PriceCompareTable />
          </div>
        </section>

        <section className="mt-20 sm:mt-28">
          <h2 className="max-w-3xl">Wird jeden Monat besser.</h2>
          <p className="mt-5 max-w-2xl text-soft">
            Updates und Fortentwicklung sind in jedem Tarif enthalten. Kein Aufpreis, kein Neukauf.
          </p>
        </section>

        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
