import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import MarktBuehne from "@/components/site/MarktBuehne";
import TeamBand from "@/components/site/TeamBand";
import MarktReise from "@/components/site/MarktReise";
import { MarktTafeln, MarktWand } from "@/components/site/MarktFilm";
import { SbnFragen, SbnMehr, faqLd } from "@/components/site/SeitenTeile";
import { MARKET_ON } from "@/lib/market-switch";
import { redirect } from "next/navigation";
import { getServerT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return { title: `${t("site.mp.metaTitle")} | ${BRAND.name}`, description: t("site.mp.metaDesc"), alternates: { canonical: "/marktplatz" } };
}

/**
 * Marktplatz als Kamerafahrt (Stefan, 27.12.2026): Auftakt und die vier Schritte gehen ineinander über,
 * über den ganzen Bildschirm (MarktReise), danach Beispielansicht, zwei Tafeln, Fotowand, Team, Fragen.
 */
export default async function MarktplatzPage() {
  if (!MARKET_ON) redirect("/funktionen");
  const { t } = await getServerT();
  const fragen = [1, 2, 3, 4, 5].map((n) => [t(`site.mp.q${n}`), t(`site.mp.a${n}`)] as [string, string]);
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd(fragen)) }} />
        <div className="sbn mpn">
          <MarktReise />

          <div id="marktplatz"><MarktBuehne /></div>

          <MarktTafeln />
          <MarktWand />

          <TeamBand />

          <SbnFragen titel={t("site.mp.faq")} fragen={fragen} />
          <SbnMehr links={[["/berufe", t("site.mpn.l1")], ["/preise", t("site.mpn.l2")], ["/ablauf", t("site.hero.more")]]} />
        </div>
        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
