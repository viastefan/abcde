import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import Iphone from "@/components/site/Iphone";
import { SbnFragen, SbnKopf, faqLd } from "@/components/site/SeitenTeile";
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
    images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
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

const FRAGEN: [string, string][] = [
  ["Wie startet eine Schicht in Stundello?", "Mit einem Klick am Einsatzort. Zeit und Standort sind damit erfasst."],
  ["Was läuft während der Schicht mit?", "Pausen, Momente und Aufgaben laufen in derselben Schicht mit."],
  ["Was passiert am Ende der Schicht?", "Die Schicht ist dokumentiert und versandbereit. Aus den Stunden wird die Rechnung."],
  ["Brauche ich einen Demo-Termin?", "Nein. Stundello startet kostenlos im Browser, ohne Verkaufsgespräch und ohne Wartezeit."],
];

export default function AblaufPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([jsonLd, faqLd(FRAGEN)]) }} />
        <div className="sbn">
          <SbnKopf h1={<>So funktioniert es.</>} text="Drei Schritte: vom ersten Klick am Einsatzort bis zur Rechnung aus den Stunden.">
            <Link prefetch={false} href="/register?von=ablauf" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Kostenlos starten</Link>
            <Link prefetch={false} href="/demo-start" className="sbn-link">Demo ansehen</Link>
          </SbnKopf>

          <div className="abl">
            {steps.map((st, i) => (
              <article key={st.nr} className={`abl-k abl-${st.nr}`}>
                <div className="abl-tx">
                  <span className="abl-nr">0{st.nr}</span>
                  <h2>{st.title}</h2>
                  <p>{st.text}</p>
                </div>
                <div className="abl-bild" aria-hidden>
                  <i className={`mu mu-${["himmel", "wiese", "sand"][i]}`} />
                  {i === 0 && <Iphone src="/media/handy/heute.webp?v=11" />}
                  {i === 1 && <Iphone src="/media/handy/aufgaben.webp?v=11" />}
                  {i === 2 && (
                    <div className="abl-doc">
                      <b>Stundenzettel</b>
                      {[["Mo", "06:02–10:04"], ["Di", "06:00–09:58"], ["Mi", "06:01–10:02"]].map(([d, z]) => (<span key={d}><em>{d}</em>{z}</span>))}
                      <i className="abl-doc-pdf">PDF</i>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>

          <section className="sbn-sek sbn-los">
            <div>
              <h2>Loslegen statt Demo buchen.</h2>
              <p>Kein Verkaufsgespräch, keine Wartezeit: Stundello startet kostenlos im Browser.</p>
            </div>
            <div className="sbn-acts">
              <Link prefetch={false} href="/register" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Kostenlos starten</Link>
              <Link prefetch={false} href="/demo-start" className="sbn-link">Demo ansehen</Link>
            </div>
          </section>

          <SbnFragen titel="Häufige Fragen zum Ablauf." fragen={FRAGEN} />
        </div>
        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
