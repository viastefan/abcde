import { BRAND } from "@/lib/brand";
import HeroStory, { HeroGrow } from "@/components/HeroStory";
import SiteNav from "@/components/SiteNav";
import DemoPlay from "@/components/DemoPlay";
import ConnectorsBand from "@/components/ConnectorsBand";
import FinaleBand from "@/components/FinaleBand";
import SiteVorteile from "@/components/SiteVorteile";
import SiteLiveWunsch from "@/components/SiteLiveWunsch";
import SiteWechsel from "@/components/SiteWechsel";
import SiteVertrauen from "@/components/SiteVertrauen";
import SiteObjekte from "@/components/SiteObjekte";
import SiteMenschen from "@/components/SiteMenschen";
import LiveShowcase from "@/components/site/LiveShowcase";
import { TARIFE, monatspreis } from "@/lib/tarif";
import PriceBand from "@/components/PriceBand";
import SiteChat from "@/components/SiteChat";
import { SiteFooter, siteScopeClass } from "@/components/SiteChrome";


const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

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
        name: `Schifta ${TARIFE[id].name}`,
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

export default function Home() {
  return (
    <div className={siteScopeClass}>
      <main className="w-full">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

        {/* Verkaufskette (Website-Umbau 13.12.2026): Hero → Beweis →
            Vorteile → Wechsel → Preise → Vertrauen → Finale. Ein Gedanke
            je Abschnitt, höchstens eine Haupttaste, keine Kicker. */}
        <SiteNav />

        <HeroGrow>
          <HeroStory />
        </HeroGrow>

        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
          <DemoPlay />
          <SiteVorteile />
          <LiveShowcase />
          <SiteObjekte />
          <SiteMenschen />
          <SiteLiveWunsch />
          <ConnectorsBand />
          <SiteWechsel />
          <PriceBand />
          <SiteVertrauen />
          <FinaleBand />
          <SiteFooter />
        </div>
      </main>
      <SiteChat />
    </div>
  );
}
