import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import SiteNav from "@/components/SiteNav";
import SiteChat from "@/components/SiteChat";
import { SiteFooter, siteScopeClass } from "@/components/SiteChrome";
import { KontaktWege } from "@/components/KontaktActions";
import KontaktFormular from "@/components/site/KontaktFormular";
import StandorteKarte from "@/components/site/StandorteKarte";
import { getServerT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";


const OG_LOCALE = { de: "de_DE", en: "en_GB", pl: "pl_PL", ru: "ru_RU" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const { t, lang } = await getServerT();
  return {
    title: `${t("site.kontakt.metaTitle")} — ${BRAND.name}`,
    description: t("site.kontakt.metaDesc"),
    alternates: { canonical: "/kontakt" },
    openGraph: {
      type: "website",
      url: "/kontakt",
      locale: OG_LOCALE[lang],
      siteName: BRAND.name,
      title: `${t("site.kontakt.metaTitle")} — ${BRAND.name}`,
      description: t("site.kontakt.ogDesc"),
      images: [{ url: "/og-stundello.png", width: 1200, height: 630, alt: BRAND.name }],
    },
  };
}

const FACES = [
  { name: "Stefan", src: "/images/stefan-480w.webp", pos: "50% 25%" },
  { name: "Ramon", src: "/images/ramon-960w.webp", pos: "50% 30%" },
] as const;

const FAKTEN: { k: string; href?: string }[] = [
  { k: "site.kontakt.f1" },
  { k: "site.kontakt.f2" },
  { k: "site.kontakt.f3", href: "/sicherheit" },
];


const jsonLd = {
  "@context": "https://schema.org",
  "@type": "ContactPage",
  "@id": `${SITE_URL}/kontakt`,
  name: `Kontakt — ${BRAND.name}`,
  url: `${SITE_URL}/kontakt`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#organization` },
};

/**
 * Kontakt im neuen Website-Design (Stefan, 13.12.2026): dieselbe Kette
 * wie die Startseite — SiteNav, große linke Headline, ruhige Flächen,
 * höchstens eine Haupttaste je Abschnitt, keine Kicker und keine Linien.
 */
export default async function KontaktPage() {
  const { t } = await getServerT();
  return (
    <div className={siteScopeClass}>
      <main className="w-full">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <SiteNav infoBar />

        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
          <section className="pb-16 pt-32 sm:pb-24 sm:pt-40">
            <span className="flex -space-x-3">
              {FACES.map((f) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={f.name}
                  src={f.src}
                  alt={f.name}
                  width={96}
                  height={96}
                  className="h-16 w-16 rounded-full object-cover ring-4 ring-paper sm:h-[76px] sm:w-[76px]"
                  style={{ objectPosition: f.pos }}
                />
              ))}
            </span>
            <h1 className="mt-8 max-w-3xl">{t("site.kontakt.h1")}</h1>
            <p className="mt-5 max-w-xl text-[18px] leading-[1.5] text-soft">
              {t("site.kontakt.text")}
            </p>
            <div className="kf-reihe">
              <KontaktFormular />
              <KontaktWege />
            </div>
          </section>

          <StandorteKarte />

          <section className="kw-fakten">
            {FAKTEN.map((f) => (
              <p key={f.k}><b>{t(`${f.k}.title`)}</b> {t(`${f.k}.text`)}</p>
            ))}
          </section>

          <section className="py-20 text-center sm:py-32">
            <h2 className="mx-auto max-w-3xl">{t("site.kontakt.testH2")}</h2>
            <p className="mx-auto mt-4 max-w-md text-[17px] leading-[1.5] text-soft">
              {t("site.kontakt.testText")}
            </p>
            <Link
              href="/register?von=kontakt"
              className="site-btn mt-10 inline-flex h-12 items-center rounded-full px-7 text-[16px] font-bold transition"
            >
              {t("site.cta.start")}
            </Link>
          </section>

          <SiteFooter />
        </div>
      </main>
      <SiteChat />
    </div>
  );
}
