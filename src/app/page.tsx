import SiteSchild from "@/components/site/SiteSchild";
import { signQr } from "@/lib/signs-qr";
import WunschGarantie from "@/components/site/WunschGarantie";
import { MARKET_ON } from "@/lib/market-switch";
import TeamBand from "@/components/site/TeamBand";
import HeroWelt from "@/components/HeroWelt";
import HeroBuehne from "@/components/site/HeroBuehne";
import SiteBento from "@/components/site/SiteBento";
import SiteLive from "@/components/site/SiteLive";
import SiteNutzen from "@/components/site/SiteNutzen";
import SiteAven from "@/components/site/SiteAven";
import SiteBanner from "@/components/site/SiteBanner";
import SiteDaten from "@/components/site/SiteDaten";
import SiteVergleich from "@/components/site/SiteVergleich";
import ScrollFx from "@/components/ScrollFx";
import { BRAND } from "@/lib/brand";
import HeroStory, { HeroGrow } from "@/components/HeroStory";
import SiteNav from "@/components/SiteNav";
import { TARIFE, monatspreis } from "@/lib/tarif";
import SiteChat from "@/components/SiteChat";
import AppStoreBar from "@/components/AppStoreBar";
import { SiteFooter, siteScopeClass } from "@/components/SiteChrome";
import { SITE_URL } from "@/lib/siteurl";



/**
 * Sichtbarkeits-Prinzip (Bündel 4): Organization + WebSite +
 * SoftwareApplication als ein verknüpfter Graph. Nur Fakten, die die
 * Seite selbst hergibt — Preise aus lib/tarif.ts (Mindestpreis je
 * Tarif als Einstieg), keine Bewertungen, keine Kundenzahlen.
 */
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icons/icon-512.png`,
      description: BRAND.description,
      founder: { "@type": "Person", name: "Stefan Dirnberger" },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      inLanguage: "de",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#app`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      description: BRAND.description,
      applicationCategory: "BusinessApplication",
      offers: (["free", "team", "ultra"] as const).map((id) => ({
        "@type": "Offer",
        name: `Stundello ${TARIFE[id].name}`,
        price: monatspreis(id, 1),
        priceCurrency: "EUR",
      })),
      operatingSystem: "Web",
      inLanguage: "de",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

/** Echter Code zum Scannen, gerechnet beim Bauen: führt auf das Muster, das nichts speichert. */
const MUSTER = signQr("https://www.stundello.de/r/muster");

export default function Home() {
  return (
    <div className={siteScopeClass}>
      <main className="w-full">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

        {/* Verkaufskette (Website-Umbau 13.12.2026): Hero → Beweis →
            Vorteile → Wechsel → Preise → Vertrauen → Finale. Ein Gedanke
            je Abschnitt, höchstens eine Haupttaste, keine Kicker. */}
        <SiteNav infoBar />
        <ScrollFx />

        <div className="hero-mit-rauch">
        <span className="hero-rauch" aria-hidden><i /><i /></span>
        <HeroGrow>
          <HeroStory />
        </HeroGrow>
        </div>
        <HeroBuehne />
        <div className="welt-kasten"><HeroWelt /></div>


        <SiteBento />
        <SiteAven />
        <div className="wg-start-huelle"><WunschGarantie art="start" /></div>
        <SiteVergleich />
        <SiteLive />
        <SiteSchild qr={MUSTER} />
        <SiteDaten />
        <SiteNutzen />
        {MARKET_ON && <div className="tb-start"><TeamBand href="/marktplatz" knopf="site.tb.zum" /></div>}
        <SiteBanner />

        <SiteFooter />
      </main>
      <SiteChat />
      <AppStoreBar />
    </div>
  );
}
