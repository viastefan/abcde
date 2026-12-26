import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import SiteChat from "@/components/SiteChat";
import { siteScopeClass } from "@/components/SiteChrome";
import { KONTAKT_MAIL } from "@/lib/kontakt";
import Anfrage from "@/components/site/Anfrage";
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
      images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
    },
  };
}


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
 * Kontakt ist seit 26.12.2026 kein Formular mehr, sondern das Fenster „Anfrage": eine Frage nach der anderen auf
 * weißem, fließendem Grund. Die Adresse bleibt für alte Links, E-Mails und Suchmaschinen; hier ist es sofort offen.
 */
export default async function KontaktPage() {
  const { t } = await getServerT();
  return (
    <div className={siteScopeClass}>
      <main className="w-full">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <div className="mx-auto w-full max-w-6xl px-5 py-24 sm:px-8">
          <h1>{t("site.kontakt.h1")}</h1>
          <p className="mt-5 max-w-xl text-soft">{t("site.kontakt.text")}</p>
          <p className="mt-8"><a href={`mailto:${KONTAKT_MAIL}`}>{KONTAKT_MAIL}</a></p>
        </div>
        <Anfrage seite />
      </main>
      <SiteChat />
    </div>
  );
}
