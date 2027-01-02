import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Buehne, Kopf, Seite, seite as s } from "@/components/neu/Seite";
import NeuRechner from "@/components/neu/NeuRechner";
import Schritte from "@/components/neu/Schritte";

export const metadata: Metadata = {
  title: `So funktioniert es — ${BRAND.name}`,
  description:
    "In drei Schritten: Schicht am Einsatzort starten, arbeiten, fertig — dokumentiert und versandbereit. Ohne Verkaufsgespräch, kostenlos im Browser.",
  alternates: { canonical: "/ablauf" },
  openGraph: {
    type: "website",
    url: "/ablauf",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `So funktioniert es — ${BRAND.name}`,
    description: "Schicht starten, arbeiten, fertig — der Ablauf in drei Schritten.",
    images: [{ url: "/og-stundello.png?v=7", width: 1200, height: 630, alt: BRAND.name }],
  },
};

/** Die drei Ablauf-Schritte — bis 12.12.2026 Sektion der Startseite,
    mit dem 6-Abschnitte-Schnitt (Nr. 117) hierher gezogen. */
const steps = [
  {
    nr: "1",
    title: "Schicht starten",
    text: "Am Einsatzort auf „Schicht starten“ klicken, und Zeit und Standort sind erfasst.",
  },
  {
    nr: "2",
    title: "Arbeiten",
    text: "Pausen, Momente und Aufgaben laufen in derselben Schicht mit.",
  },
  {
    nr: "3",
    title: "Fertig",
    text: "Dokumentiert und versandbereit. Aus den Stunden wird die Rechnung.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/ablauf`,
  name: `So funktioniert es — ${BRAND.name}`,
  url: `${SITE_URL}/ablauf`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

/** So funktioniert es (Stefan, 31.12.2026: „mehr wie die alte Seite, aber neuer Stil"): oben die App im Büro, dann die drei Schritte groß mit Telefon und Stundenzettel, mehr nicht (Stefan, 31.12.2026: „weniger Inhalt"). */
export default function AblaufPage() {
  return (
    <Seite krume={["/ablauf", "So läuft es ab"]} ld={jsonLd}>
      <Kopf h1="So funktioniert es." satz="Drei Schritte: vom ersten Klick am Einsatzort bis zur Rechnung aus den Stunden." tasten={[["/register?von=ablauf", "Kostenlos starten"], ["/demo-start", "Demo ansehen"]]}>
        <Buehne hoch><NeuRechner titel="Stundello am Rechner" /></Buehne>
      </Kopf>
      <section className={s.teil} data-grau><Schritte schritte={steps} /></section>
    </Seite>
  );
}
