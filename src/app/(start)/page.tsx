import { Suspense } from "react";
import NeuHero from "@/components/neu/NeuHero";
import NeuEinblick from "@/components/neu/NeuEinblick";
import NeuKarten from "@/components/neu/NeuKarten";
import NeuNello from "@/components/neu/NeuNello";
import NeuSchluss from "@/components/neu/NeuSchluss";
import NeuAppHinweis from "@/components/neu/NeuAppHinweis";
import NeuKopf from "@/components/neu/NeuKopf";
import Regie from "@/components/neu/Regie";
import NeuStreifen from "@/components/neu/NeuStreifen";
import NeuChat from "@/components/neu/NeuChat";
import NeuFuss from "@/components/neu/NeuFuss";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { TARIFE, monatspreis } from "@/lib/tarif";
import s from "@/components/neu/neu.module.css";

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

/** Startseite (Stefan, 31.12.2026: „ersetze die aktuelle Startseite durch das Artefakt"). Die Abschnitte stehen in components/neu. Die vorige Fassung liegt im Verlauf von Git (Commit 24add77). */
export default function Home() {
  return (
    <main className={s.seite}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {/* Jeder Abschnitt wird für sich zum Leben erweckt (Suspense), der Kopfbereich zuerst: so fallen die Tropfen sofort und nicht erst, wenn die ganze Seite bereit ist. */}
      <NeuHero />
      <Regie />
      <Suspense><NeuEinblick /></Suspense>
      <Suspense><NeuStreifen /></Suspense>
      <Suspense><NeuKarten /></Suspense>
      <Suspense><NeuNello /></Suspense>
      <Suspense><NeuSchluss /></Suspense>
      <NeuKopf start />
      <Suspense><NeuAppHinweis /></Suspense>
      <Suspense><div className="site-scope" style={{ display: "contents" }}><NeuFuss /><NeuChat /></div></Suspense>
    </main>
  );
}
