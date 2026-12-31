import type { Metadata } from "next";
import Grafik from "@/components/neu/Grafiken";
import NeuKi from "@/components/neu/NeuKi";
import { Seite } from "@/components/neu/Seite";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";
import { TARIFE } from "@/lib/tarif";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return {
    title: `${t("site.ki.metaTitle")} — ${BRAND.name}`,
    description: t("site.ki.metaDesc"),
    alternates: { canonical: "/ki" },
  };
}

/** Nello-Seite im neuen Stil (Inhalt in NeuKi.tsx). */
export default function KiPage() {
  return (
    <Seite ld={{ "@context": "https://schema.org", "@type": "WebPage", "@id": `${SITE_URL}/ki`, url: `${SITE_URL}/ki`, name: `Stundello KI — ${BRAND.name}`, inLanguage: "de", isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` } }}>
      <NeuKi tarif={TARIFE.ultra.name} bild={{ plan: <Grafik n="plan" />, schicht: <Grafik n="schicht" />, frage: <Grafik n="frage" /> }} />
    </Seite>
  );
}
