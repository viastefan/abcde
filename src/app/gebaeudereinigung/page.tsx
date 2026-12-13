import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import LiveReveal from "@/components/site/LiveReveal";
import LiveChecklist from "@/components/site/LiveChecklist";
import LiveShift from "@/components/site/LiveShift";
import { getServerT } from "@/lib/i18n/server";

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app").replace(/\/$/, "");
const OG_LOCALE = { de: "de_DE", en: "en_GB", pl: "pl_PL", ru: "ru_RU" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang } = await getServerT();
  return {
    title: `${t("site.gr.metaTitle")} — ${BRAND.name}`,
    description: t("site.gr.metaDesc"),
    alternates: { canonical: "/gebaeudereinigung" },
    openGraph: {
      type: "website",
      url: "/gebaeudereinigung",
      locale: OG_LOCALE[lang],
      siteName: BRAND.name,
      title: `${t("site.gr.metaTitle")} — ${BRAND.name}`,
      description: t("site.gr.metaDesc"),
      images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
    },
  };
}

/** Bausteine für die Gebäudereinigung — nur, was im Produkt gebaut ist. */
const BLOCKS = [
  { k: "1", icon: "objekte" },
  { k: "2", icon: "aufgaben" },
  { k: "3", icon: "rundgang" },
  { k: "4", icon: "kontrolle" },
  { k: "5", icon: "uhr" },
  { k: "6", icon: "chat" },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/gebaeudereinigung`,
      name: `Software für Gebäudereinigung — ${BRAND.name}`,
      url: `${SITE_URL}/gebaeudereinigung`,
      inLanguage: "de",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#app` },
    },
    {
      "@type": "Service",
      name: "Zeiterfassung und Schichtplanung für die Gebäudereinigung",
      serviceType: "BusinessApplication",
      provider: { "@id": `${SITE_URL}/#organization` },
      areaServed: "DE",
      audience: { "@type": "BusinessAudience", audienceType: "Gebäudereinigung" },
    },
  ],
};

export default async function GebaeudereinigungPage() {
  const { t } = await getServerT();
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

        <section className="pt-16 sm:pt-24">
          <h1 className="max-w-4xl">{t("site.gr.h1")}</h1>
          <p className="mt-6 max-w-2xl text-soft">{t("site.gr.lead")}</p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href="/register?von=gebaeudereinigung" className="inline-flex h-12 items-center rounded-full bg-ink px-6 text-[16px] font-bold text-paper transition active:scale-95">
              {t("site.nav.register")}
            </Link>
            <Link href="/wechsel" className="text-[16px] font-bold text-ink transition hover:opacity-70">
              {t("site.gr.switchLink")}
            </Link>
          </div>
        </section>

        <section className="lv wx-hero-stage">
          <LiveReveal side="left">
            <div className="lv-stage">
              <figure className="lv-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/photos/reinigung-treppenhaus.jpg" alt={t("site.gr.photo1")} style={{ objectPosition: "50% 40%" }} />
              </figure>
              <div className="lv-ui"><LiveShift /></div>
            </div>
            <div className="lv-copy">
              <h3>{t("site.gr.live1.h")}</h3>
              <p className="mt-3 text-soft">{t("site.gr.live1.p")}</p>
            </div>
          </LiveReveal>
        </section>

        <section className="py-20 sm:py-32">
          <h2 className="max-w-3xl">{t("site.gr.blocks.h2")}</h2>
          <div className="wx-cards is-3 mt-12">
            {BLOCKS.map((b) => (
              <article key={b.k} className="wx-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/icons3d/${b.icon}.png`} alt="" aria-hidden />
                <h3>{t(`site.gr.b${b.k}.h`)}</h3>
                <p>{t(`site.gr.b${b.k}.p`)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="lv pb-20 sm:pb-32">
          <LiveReveal side="right">
            <div className="lv-stage">
              <figure className="lv-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/photos/glas-reinigung-1.jpg" alt={t("site.gr.photo2")} loading="lazy" />
              </figure>
              <div className="lv-ui"><LiveChecklist /></div>
            </div>
            <div className="lv-copy">
              <h3>{t("site.gr.live2.h")}</h3>
              <p className="mt-3 text-soft">{t("site.gr.live2.p")}</p>
            </div>
          </LiveReveal>
        </section>

        <section className="pb-16 sm:pb-24">
          <h2 className="max-w-3xl">{t("site.gr.switch.h2")}</h2>
          <p className="mt-5 max-w-2xl text-soft">{t("site.gr.switch.text")}</p>
          <Link href="/wechsel" className="mt-8 inline-flex h-12 items-center rounded-full bg-ink px-6 text-[16px] font-bold text-paper transition active:scale-95">
            {t("site.gr.switch.btn")}
          </Link>
        </section>

        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
