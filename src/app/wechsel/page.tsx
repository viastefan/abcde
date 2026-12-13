import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import LiveImport from "@/components/site/LiveImport";
import LiveReveal from "@/components/site/LiveReveal";
import { getServerT } from "@/lib/i18n/server";
import WechselCta from "./WechselCta";

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app").replace(/\/$/, "");
const OG_LOCALE = { de: "de_DE", en: "en_GB", pl: "pl_PL", ru: "ru_RU" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang } = await getServerT();
  return {
    title: `${t("site.wx.metaTitle")} — ${BRAND.name}`,
    description: t("site.wx.metaDesc"),
    alternates: { canonical: "/wechsel" },
    openGraph: {
      type: "website",
      url: "/wechsel",
      locale: OG_LOCALE[lang],
      siteName: BRAND.name,
      title: `${t("site.wx.metaTitle")} — ${BRAND.name}`,
      description: t("site.wx.metaDesc"),
      images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
    },
  };
}

/** Was mitkommt — die Arten des Import-Assistenten (ImportWizard.tsx). */
const MOVES = [
  { k: "employees", icon: "team" },
  { k: "sites", icon: "objekte" },
  { k: "schedule", icon: "kalender" },
  { k: "customers", icon: "vertrag" },
  { k: "tasks", icon: "aufgaben" },
  { k: "times", icon: "sanduhr" },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/wechsel`,
  name: `Von PlanD zu ${BRAND.name}`,
  url: `${SITE_URL}/wechsel`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

export default async function WechselPage() {
  const { t } = await getServerT();
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

        <PageHero title={t("site.wx.h1")} text={t("site.wx.lead")}>
          <WechselCta className="mt-9" />
        </PageHero>

        {/* Der Wechsel-Check, live: links der Ablauf, rechts der Import mit Beispieldaten. */}
        <section className="py-20 sm:py-28">
          <LiveReveal className="wx-split">
            <div className="lv-copy">
              <h2>{t("site.wx.check.h2")}</h2>
              <p className="mt-5 text-soft">{t("site.wx.check.p1")}</p>
              <p className="mt-4 text-soft">{t("site.wx.check.p2")}</p>
            </div>
            <div className="lv-ui wx-live">
              <LiveImport />
            </div>
          </LiveReveal>
        </section>

        <section className="py-16 sm:py-24">
          <h2 className="max-w-3xl">{t("site.wx.moves.h2")}</h2>
          <p className="mt-5 max-w-2xl text-soft">{t("site.wx.moves.text")}</p>
          <div className="wx-cards is-3 mt-12">
            {MOVES.map((m) => (
              <article key={m.k} className="wx-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/icons3d/${m.icon}.png`} alt="" aria-hidden />
                <h3>{t(`site.wx.moves.${m.k}.h`)}</h3>
                <p>{t(`site.wx.moves.${m.k}.p`)}</p>
              </article>
            ))}
          </div>
        </section>

        <figure className="wx-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/team-buero.jpg" alt={t("site.wx.photoAlt")} loading="lazy" />
        </figure>

        <section className="py-20 sm:py-28">
          <h2 className="max-w-3xl">{t("site.wx.steps.h2")}</h2>
          <ol className="wx-steps mt-12">
            {[1, 2, 3].map((n) => (
              <li key={n} className="wx-step">
                <span className="wx-n">{n}</span>
                <h3>{t(`site.wx.steps.${n}.h`)}</h3>
                <p>{t(`site.wx.steps.${n}.p`)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="pb-16 sm:pb-24">
          <h2 className="max-w-3xl">{t("site.wx.honest.h2")}</h2>
          <div className="wx-cards is-3 mt-12">
            {[1, 2, 3].map((n) => (
              <article key={n} className="wx-card">
                <h3 className="!mt-0">{t(`site.wx.honest.${n}.h`)}</h3>
                <p>{t(`site.wx.honest.${n}.p`)}</p>
              </article>
            ))}
          </div>
          <WechselCta className="mt-12" />
          <Link href="/vergleich" className="mt-6 inline-block text-[16px] font-bold text-soft transition hover:text-ink">
            {t("site.wx.compare")}
          </Link>
        </section>

        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
