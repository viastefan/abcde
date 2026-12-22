import { SITE_URL } from "@/lib/siteurl";
import KiKarten from "@/components/site/KiKarten";
import KiRollen from "@/components/site/KiRollen";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { TARIFE, euro, proKopf } from "@/lib/tarif";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import AvenIntro from "@/components/site/AvenIntro";
import FinaleBand from "@/components/FinaleBand";
import { KiFaehig, KiKopf, KiSicher, KiTag, KiTarife, KiWoche } from "@/components/site/KiNeu";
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
        <AvenIntro titel="site.kx.film" />
        <KiWoche tarif={TARIFE.ultra.name} />
        <KiFaehig />
        <KiSicher />
        <KiTarife preise={{ free: TARIFE.free.name, team: TARIFE.team.name, ultra: TARIFE.ultra.name, teamP: euro(proKopf("team") ?? 0), ultraP: euro(proKopf("ultra") ?? 0) }} />
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
          <FinaleBand />
        </div>
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
