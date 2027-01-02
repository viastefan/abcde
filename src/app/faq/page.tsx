import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { getServerLang } from "@/lib/i18n/server";
import type { Lang } from "@/lib/i18n/core";
import FragenListe from "@/components/neu/FragenListe";
import { Kopf, Seite } from "@/components/neu/Seite";
import { TEXTE } from "./texte";
import { SITE_URL } from "@/lib/siteurl";

const LOCALE: Record<Lang, string> = { de: "de_DE", en: "en_GB", pl: "pl_PL", ru: "ru_RU" };

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getServerLang(), x = TEXTE[lang], title = `${x.titel} — ${BRAND.name}`;
  return {
    title, description: x.meta,
    alternates: { canonical: "/faq" },
    openGraph: { type: "website", url: "/faq", locale: LOCALE[lang], siteName: BRAND.name, title, description: x.og, images: [{ url: "/og-stundello.png?v=7", width: 1200, height: 630, alt: BRAND.name }] },
  };
}

/** Fragen im neuen Stil (Stefan, 31.12.2026): Suche, Themen, Antworten zum Aufklappen. */
export default async function FaqPage() {
  const lang = await getServerLang(), x = TEXTE[lang];
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${SITE_URL}/faq`,
    url: `${SITE_URL}/faq`,
    inLanguage: lang,
    mainEntity: x.gruppen.flatMap(([, fragen]) => fragen).map(([f, a]) => ({ "@type": "Question", name: f, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  return (
    <Seite krume={["/faq", "Fragen & Antworten"]} ld={ld}>
      <Kopf h1={x.h1} grau={x.grau} satz={x.satz} tasten={[["/kontakt", x.taste]]} />
      <FragenListe groups={x.gruppen.map(([title, fragen]) => ({ title, items: fragen.map(([q, a]) => ({ q, a })) }))} />
    </Seite>
  );
}
