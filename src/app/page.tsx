import Link from "next/link";
import { BRAND } from "@/lib/brand";
import HeroStory, { HeroGrow } from "@/components/HeroStory";
import SiteNav from "@/components/SiteNav";
import DemoPlay from "@/components/DemoPlay";
import ConnectorsBand from "@/components/ConnectorsBand";
import FinaleBand from "@/components/FinaleBand";
import Reveal from "@/components/Reveal";
import PriceBand from "@/components/PriceBand";
import SiteChat from "@/components/SiteChat";
import { SiteFooter, siteScopeClass } from "@/components/SiteChrome";


const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

/**
 * Sichtbarkeits-Prinzip (Bündel 4): Organization + WebSite +
 * SoftwareApplication als ein verknüpfter Graph. Nur Fakten, die die
 * Seite selbst hergibt — keine Preise (Team-Preise sind laut FAQ noch
 * nicht festgelegt), keine Bewertungen, keine Kundenzahlen.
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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Neu aufgebaut am 13.12.2026 („komplett clean wie bei Claude"):
          Kopf ohne Info-Leiste, mittiger Hero mit Schifta Iris und
          Mini-Video, drei Karten, spielbare Demo, Konnektoren, Preise,
          Abschluss. Personen-Kugel und Hero-Ebenen sind raus. */}
      <SiteNav infoBar />

      {/* Hero wie vorher (Stefan, 13.12.2026: „die alte war wärmer"):
          eingerückter Container, der beim Scrollen breit wird, mit dem
          Video darin. Kein Geräte-Mockup mehr darunter. */}
      <HeroGrow>
        <HeroStory />
      </HeroGrow>

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <DemoPlay />
      </div>

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      {/* KI-Konnektoren — eigene KI verbinden (Bündel 13, 11.12.2026) */}
      <ConnectorsBand />

      {/* Preis & Vergleich — nur belegte Fakten (11.12.2026) */}
      <PriceBand />

      {/* Abschluss: animierte IRIS-Bühne statt statischer CTA-Fläche
          (Stefan, 11.12.2026, 16:05 Uhr) */}
      <div className="py-16 sm:py-24">
        <FinaleBand />
      </div>

      {/* Fuß */}
      <SiteFooter />
      </div>
    </main>
    <SiteChat />
    </div>
  );
}
