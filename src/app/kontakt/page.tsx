import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";
import { Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import Mosaik, { type Stein } from "@/components/neu/Motive";
import Kontakt from "@/components/neu/Kontakt";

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

/** Kontakt als richtige Seite im neuen Stil (Stefan, 31.12.2026). Links auf /kontakt öffnen auf der Website weiter das Fenster „Anfrage“; wer die Adresse direkt aufruft, bekommt das Formular hier. */
export default async function KontaktPage() {
  const { t } = await getServerT();
  return (
    <Seite ld={jsonLd}>
      <Kopf h1={t("site.kontakt.h1")} satz={t("site.kontakt.text")}><Kontakt /></Kopf>
      <Teil h={t("site.kontakt.faktenH2")} grau>
        <Mosaik steine={(["frankfurt", "zwei", "pruefid"] as Stein["m"][]).map((m, i) => ({ m, h: t(`site.kontakt.f${i + 1}.title`), p: t(`site.kontakt.f${i + 1}.text`) }))} />
        <Mehr links={[["/sicherheit", t("site.kontakt.f3.link")], ["/faq", t("site.nav.faq")], ["/docs", t("site.nav.docs")]]} />
      </Teil>
    </Seite>
  );
}
