import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import PriceCalculator, { PriceCompareTable } from "@/components/PriceCalculator";
import PriceCards from "@/components/site/PriceCards";
import { STAFFEL_AB, TEAM_PREIS_EUR_PRO_PERSON, ULTRA_PREIS_EUR_PRO_PERSON, monatspreis } from "@/lib/tarif";
import { getServerT } from "@/lib/i18n/server";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

const OG_LOCALE = { de: "de_DE", en: "en_GB", pl: "pl_PL", ru: "ru_RU" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang } = await getServerT();
  return {
    title: `${t("site.preise.metaTitle", { p: TEAM_PREIS_EUR_PRO_PERSON ?? "" })} — ${BRAND.name}`,
    description: t("site.preise.metaDesc", { a: TEAM_PREIS_EUR_PRO_PERSON ?? "", b: ULTRA_PREIS_EUR_PRO_PERSON ?? "" }),
    alternates: { canonical: "/preise" },
    openGraph: {
      type: "website",
      url: "/preise",
      locale: OG_LOCALE[lang],
      siteName: BRAND.name,
      title: `${t("site.preise.ogTitle")} — ${BRAND.name}`,
      description: t("site.preise.ogDesc", { p: TEAM_PREIS_EUR_PRO_PERSON ?? "" }),
      images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
    },
  };
}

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
 * eine Haupttaste), drei Tarife ohne eigene Tasten, Preistabelle bei
 * 5 / 15 / 50 Mitarbeitern.
 */
export default async function PreisePage() {
  const { t } = await getServerT();
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

        <PageHero
          title={t("site.price.h2", { p: TEAM_PREIS_EUR_PRO_PERSON ?? "" })}
          text={t("site.preise.heroText")}
        />

        <section className="mt-14 sm:mt-20">
          <PriceCalculator />
        </section>

        {/* Tarife 2.0 mit Monat/Jahr-Schalter (Stefan, 14.12.2026, 01:35 Uhr). */}
        <PriceCards />

        <section className="mt-20 sm:mt-28">
          <h2 className="max-w-3xl">{t("site.preise.tableH2")}</h2>
          <p className="mt-5 max-w-2xl text-soft">
            {t("site.preise.tableText", { a: monatspreis("team", 15), b: monatspreis("ultra", 15), n: STAFFEL_AB })}
          </p>
          <div className="mt-10">
            <PriceCompareTable />
          </div>
        </section>

        <section className="mt-20 sm:mt-28">
          <h2 className="max-w-3xl">{t("site.preise.betterH2")}</h2>
          <p className="mt-5 max-w-2xl text-soft">
            {t("site.preise.betterText")}
          </p>
        </section>

        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
