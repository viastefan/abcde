import { SITE_URL } from "@/lib/siteurl";
import KiKarten from "@/components/site/KiKarten";
import KiRollen from "@/components/site/KiRollen";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { TARIFE, euro, proKopf } from "@/lib/tarif";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import AvenIntro from "@/components/site/AvenIntro";
import AvenHoeren from "@/components/site/AvenHoeren";
import FinaleBand from "@/components/FinaleBand";
import { KiKopf, KiTag } from "@/components/site/KiNeu";
import KiMehr from "@/components/site/KiMehr";
import SiteBanner from "@/components/site/SiteBanner";
import { getServerT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return {
    title: `${t("site.ki.metaTitle")} — ${BRAND.name}`,
    description: t("site.ki.metaDesc"),
    alternates: { canonical: "/ki" },
  };
}

/** Unterseite „Stundello KI“ im neuen Stil (Stefan, 17.12.2026). */
export default function KiPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="w-full">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "WebPage", "@id": `${SITE_URL}/ki`, url: `${SITE_URL}/ki`, name: `Stundello KI — ${BRAND.name}`, inLanguage: "de", isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` } }) }} />
        <KiKopf />
        <KiTag />
        <KiRollen />
        <KiKarten />
        <AvenHoeren gross />
        <AvenIntro titel="site.kx.film" />
        <KiMehr tarif={TARIFE.ultra.name} preise={{ free: TARIFE.free.name, team: TARIFE.team.name, ultra: TARIFE.ultra.name, teamP: euro(proKopf("team") ?? 0), ultraP: euro(proKopf("ultra") ?? 0) }} />
        <SiteBanner />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
