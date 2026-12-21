import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import LiveReveal from "@/components/site/LiveReveal";
import LiveChecklist from "@/components/site/LiveChecklist";
import LiveShift from "@/components/site/LiveShift";
import { getServerT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";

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
      images: [{ url: "/og-stundello.png", width: 1200, height: 630, alt: BRAND.name }],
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

/** Uhrzeiten eines echten Ablaufs, Texte in site.gr.d1 bis d6. */
const DAY = [
  { k: 1, at: "05:40", icon: "team" },
  { k: 2, at: "06:00", icon: "uhr" },
  { k: 3, at: "07:20", icon: "preise" },
  { k: 4, at: "09:45", icon: "aufgaben" },
  { k: 5, at: "13:00", icon: "rundgang" },
  { k: 6, at: "16:30", icon: "rechnung" },
];

const ARTS = [
  { k: 1, img: "boden-reinigung-1", pos: "32% 50%" },
  { k: 2, img: "fenster-reinigung-1", pos: "78% 40%" },
  { k: 3, img: "praxis-raum-1", pos: "45% 50%" },
  { k: 4, img: "schule-raum-1", pos: "50% 62%" },
  { k: 5, img: "hotel-reinigung-1", pos: "50% 40%" },
  { k: 6, img: "kueche-reinigung-1", pos: "50% 50%" },
];

/** Pflichten in Deutschland, geprüft am 15.12.2026. Neue Zahlen nur mit Quelle eintragen. */
const LAW = [
  { k: 1, src: "§ 17 MiLoG", url: "https://www.gesetze-im-internet.de/milog/__17.html" },
  { k: 2, src: "§ 17 MiLoG", url: "https://www.gesetze-im-internet.de/milog/__17.html" },
  { k: 3, src: "§ 4 ArbZG", url: "https://www.gesetze-im-internet.de/arbzg/__4.html" },
  { k: 4, src: "§ 2a SchwarzArbG", url: "https://www.gesetze-im-internet.de/schwarzarbg_2004/__2a.html" },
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

        <section className="gr-hero site-keep">
          <div className="gr-hero-t">
            <h1>{t("site.gr.h1")}</h1>
            <p>{t("site.gr.lead")}</p>
            <div className="gr-cta">
              <Link href="/register?von=gebaeudereinigung" className="is-main">{t("site.nav.register")}</Link>
              <Link href="/wechsel">{t("site.gr.switchLink").replace(" →", "")}</Link>
            </div>
          </div>
          <div className="gr-stage">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="gr-photo" src="/photos/team-ruecken-1.jpg" alt="" fetchPriority="high" />
            <picture className="gr-mac">
              <source media="(max-width: 760px)" srcSet="/media/funktionen/plan-h.jpg" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/media/funktionen/plan.jpg" alt={t("site.fs.plan.p")} />
            </picture>
          </div>
          <ul className="gr-facts">
            {[1, 2, 3].map((n) => <li key={n}><b>{t(`site.gr.f${n}.b`)}</b>{t(`site.gr.f${n}.t`)}</li>)}
          </ul>
        </section>

        <section className="lv wx-hero-stage">
          <LiveReveal side="left">
            <div className="lv-stage">
              <figure className="lv-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/photos/fenster-reinigung-1.jpg" alt={t("site.gr.photo1")} style={{ objectPosition: "50% 40%" }} />
              </figure>
              <div className="lv-ui"><LiveShift /></div>
            </div>
            <div className="lv-copy">
              <h3>{t("site.gr.live1.h")}</h3>
              <p className="mt-3 text-soft">{t("site.gr.live1.p")}</p>
            </div>
          </LiveReveal>
        </section>

        {/* Ein Tag im Betrieb: sechs echte Abläufe aus der App, in der Reihenfolge des Tages. */}
        <section className="gr-day site-keep">
          <header><h2>{t("site.gr.d.h")}</h2><p>{t("site.gr.d.p")}</p></header>
          <ol>
            {DAY.map((d) => (
              <li key={d.k}>
                <time>{d.at}</time>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/icons3d/${d.icon}.png`} alt="" aria-hidden loading="lazy" />
                <div><h3>{t(`site.gr.d${d.k}.h`)}</h3><p>{t(`site.gr.d${d.k}.p`)}</p></div>
              </li>
            ))}
          </ol>
        </section>

        <section className="gr-blocks py-20 sm:py-32">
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

        <section className="gr-arts site-keep">
          <h2>{t("site.gr.a.h")}</h2>
          <ul data-hscroll>
            {ARTS.map((x) => (
              <li key={x.k}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/photos/${x.img}.jpg`} alt="" loading="lazy" style={{ objectPosition: x.pos }} />
                <div><h3>{t(`site.gr.a${x.k}.h`)}</h3><p>{t(`site.gr.a${x.k}.p`)}</p></div>
              </li>
            ))}
          </ul>
        </section>

        <section className="gr-proof site-keep">
          <div><h2>{t("site.gr.q.h")}</h2><p>{t("site.gr.q.p")}</p></div>
          <picture>
            <source media="(max-width: 760px)" srcSet="/media/funktionen/kontrolle-h.jpg" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/media/funktionen/kontrolle.jpg" alt={t("site.fs.kontrolle.p")} loading="lazy" />
          </picture>
        </section>

        <section className="gr-law site-keep">
          <header><h2>{t("site.gr.l.h")}</h2><p>{t("site.gr.l.p")}</p></header>
          <ul>
            {LAW.map((l) => (
              <li key={l.k}>
                <b>{t(`site.gr.l${l.k}.b`)}</b><h3>{t(`site.gr.l${l.k}.h`)}</h3><p>{t(`site.gr.l${l.k}.p`)}</p>
                <a href={l.url} target="_blank" rel="noreferrer">{l.src}</a>
              </li>
            ))}
          </ul>
          <p className="gr-note">{t("site.gr.l.note")}</p>
        </section>

        <section className="mp-faq gr-faq site-keep">
          <h2>{t("site.gr.faq.h")}</h2>
          {[1, 2, 3, 4, 5].map((n) => (
            <details key={n}><summary>{t(`site.gr.q${n}.q`)}</summary><p>{t(`site.gr.q${n}.a`)}</p></details>
          ))}
        </section>

        <section className="pb-16 sm:pb-24">
          <h2 className="max-w-3xl">{t("site.gr.switch.h2")}</h2>
          <p className="mt-5 max-w-2xl text-soft">{t("site.gr.switch.text")}</p>
          <Link href="/wechsel" className="mt-8 inline-flex h-12 items-center rounded-full bg-ink px-6 text-[16px] font-bold text-paper transition active:scale-95">
            {t("site.gr.switch.btn")}
          </Link>
        </section>

        <CtaBand variant="reinigung" />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
