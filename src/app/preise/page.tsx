import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import PriceCalculator, { PriceCompareTable } from "@/components/PriceCalculator";
import {
  STAFFEL_AB,
  TARIFE,
  TEAM_MINDEST_EUR,
  TEAM_PREIS_EUR_PRO_PERSON,
  ULTRA_MINDEST_EUR,
  ULTRA_PREIS_EUR_PRO_PERSON,
  monatspreis,
  ULTRA_NEUKUNDEN_RABATT_PROZENT,
  euro,
  ultraAktionspreis,
} from "@/lib/tarif";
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

        {/* Tarife 2.0 (Stefan, 13.12.2026, 22:24 Uhr: „moderner"): Team als
            empfohlene, dunkle Karte, Ultra mit Kupfer-Kante, Free hell. */}
        <section className="mt-20 grid gap-4 sm:mt-28 lg:grid-cols-3 lg:items-stretch">
          {(["free", "team", "ultra"] as const).map((id) => (
            <article key={id} className={`pc-card pc-${id} site-keep`}>
              <div className="flex items-center justify-between gap-3">
                <p className="site-h3">{id === "free" ? "Free" : `Schifta ${TARIFE[id].name}`}</p>
                {id === "team" && <span className="pc-pop">{t("site.preise.popular")}</span>}
              </div>
              {id === "ultra" && ULTRA_NEUKUNDEN_RABATT_PROZENT ? (
                <>
                  <p className="pc-deal mt-4 inline-flex h-8 items-center rounded-full px-3 text-[14px] font-bold">
                    {t("site.preise.neukunden", { p: ULTRA_NEUKUNDEN_RABATT_PROZENT })}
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
                  ? t("site.tarif.free.claim")
                  : id === "ultra" && ULTRA_NEUKUNDEN_RABATT_PROZENT
                    ? t("site.preise.ultraLine")
                    : `${t("site.preise.perMonth", { p: euro((id === "ultra" ? ULTRA_PREIS_EUR_PRO_PERSON : TEAM_PREIS_EUR_PRO_PERSON) ?? 0) })}${t("site.preise.min", { p: id === "ultra" ? ULTRA_MINDEST_EUR : TEAM_MINDEST_EUR })}`}
              </p>
              <ul className="mt-8 flex flex-col gap-3">
                {TARIFE[id].features.map((f, i) => (
                  <li key={f} className="flex items-start gap-3 text-[17px] font-semibold leading-[1.4]">
                    <span className="pc-tick mt-[3px] flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M4 12.5l5 5L20 6.5" />
                      </svg>
                    </span>
                    {t(`site.tarif.${id}.f${i}`)}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>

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
