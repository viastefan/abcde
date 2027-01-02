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
import { PROVIDER } from "@/lib/anbieter";
import { KURZ, LANG } from "@/lib/fakten";
import { TARIFE, einstieg, monatspreis, proKopf } from "@/lib/tarif";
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
      logo: `${SITE_URL}/icons/logo-hell-512.png`,
      description: KURZ,
      founder: { "@type": "Person", name: PROVIDER.name },
      parentOrganization: { "@type": "Organization", name: PROVIDER.brand },
      address: { "@type": "PostalAddress", postalCode: PROVIDER.zipCity.split(" ")[0], addressLocality: PROVIDER.zipCity.split(" ").slice(1).join(" "), addressRegion: "Bayern", addressCountry: "DE" },
      email: PROVIDER.email,
      areaServed: ["DE", "AT", "CH"],
      knowsAbout: ["Schichtplanung", "Dienstplan", "Arbeitszeiterfassung", "Gebäudereinigung", "Reinigungsfirmen", "Stundenzettel"],
      sameAs: ["https://www.instagram.com/stundello"],
      contactPoint: { "@type": "ContactPoint", contactType: "customer support", url: `${SITE_URL}/kontakt`, email: PROVIDER.email, availableLanguage: "de" },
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
      description: `${KURZ} ${LANG}`,
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "Schichtplanung und Arbeitszeiterfassung",
      audience: { "@type": "BusinessAudience", audienceType: "Reinigungsfirmen und Gebäudereinigung" },
      featureList: ["Dienstplan und Einsatzplanung je Objekt", "Schicht am Einsatzort starten, Zeit und Pausen festhalten", "Aufgaben und Putzpläne", "Rundgang mit Foto und Bericht", "Kontrollen durch Auftraggeber", "Stundenzettel und Lohn-Export fürs Lohnbüro", "Protokoll mit Prüfsummen", "Nello, die eingebaute KI", "Konnektoren (MCP) für die eigene KI"],
      // Einstieg je Tarif: der Mindestpreis je Firma im Monat, netto. Der Preis je Mitarbeiter steht in der Beschreibung.
      offers: (["free", "team", "ultra"] as const).map((id) => ({
        "@type": "Offer",
        name: `Stundello ${TARIFE[id].name}`,
        price: monatspreis(id, 1),
        priceCurrency: "EUR",
        description: id === "free" ? "Kostenlos" : `${proKopf(id)} € je Mitarbeiter im Monat, mindestens ${einstieg(id)} € je Firma, netto`,
        url: `${SITE_URL}/preise`,
      })),
      operatingSystem: "Web",
      softwareHelp: { "@type": "CreativeWork", url: `${SITE_URL}/docs` },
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
