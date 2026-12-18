import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { SITE_URL } from "@/lib/siteurl";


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
    images: [{ url: "/og-stundello.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

/** Die drei Ablauf-Schritte — bis 12.12.2026 Sektion der Startseite,
    mit dem 6-Abschnitte-Schnitt (Nr. 117) hierher gezogen. */
const steps = [
  {
    nr: "1",
    title: "Schicht starten",
    text: "Ein Klick am Einsatzort, und Zeit und Standort sind erfasst.",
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

export default function AblaufPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <PageHero
        title="So funktioniert es."
        text="Drei Schritte: vom ersten Klick am Einsatzort bis zur Rechnung aus den Stunden."
      />

      <section className="un ab-schritte">
        <div className="ab-grid">
          {steps.map((s) => (
            <article key={s.nr} className="un-schritt">
              <span className="un-zahl" aria-hidden>{s.nr}</span>
              <h2 className="ab-h">{s.title}</h2>
              <p>{s.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Loslegen — bis 12.12.2026 Sektion der Startseite (Nr. 117). */}
      <section className="ab-los">
        <div>
          <h2 className="ab-los-h">Loslegen statt Demo buchen.</h2>
          <p>Kein Verkaufsgespräch, keine Wartezeit: Stundello startet kostenlos im Browser.</p>
        </div>
        <div className="ab-los-btns">
          <Link href="/register" className="ab-btn">Kostenlos starten</Link>
          <Link href="/demo-start" className="ab-btn ab-btn-zwei">Demo ansehen</Link>
        </div>
      </section>

      <CtaBand />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
