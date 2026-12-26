import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import PreisZugang from "@/components/site/PreisZugang";
import PreisSeite from "@/components/site/PreisSeite";
import { TEAM_PREIS_EUR_PRO_PERSON as TP, ULTRA_PREIS_EUR_PRO_PERSON as UP } from "@/lib/tarif";
import { getServerT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";


const OG_LOCALE = { de: "de_DE", en: "en_GB", pl: "pl_PL", ru: "ru_RU" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang } = await getServerT();
  return {
    title: `${t("site.preise.metaTitle", { p: TP ?? "" })} — ${BRAND.name}`,
    description: t("site.preise.metaDesc", { a: TP ?? "", b: UP ?? "" }),
    alternates: { canonical: "/preise" },
    openGraph: {
      type: "website",
      url: "/preise",
      locale: OG_LOCALE[lang],
      siteName: BRAND.name,
      title: `${t("site.preise.ogTitle")} — ${BRAND.name}`,
      description: t("site.preise.ogDesc", { p: TP ?? "" }),
      images: [{ url: "/og-stundello.png?v=4", width: 1200, height: 630, alt: BRAND.name }],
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
          title={t("site.price.h2", { p: TP ?? "" })}
          text={t("site.preise.heroText")}
        />

        <PreisSeite />
        <PreisZugang />

        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
