import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import { SbnKopf, SbnMehr } from "@/components/site/SeitenTeile";
import Unikat, { type UnikatName } from "@/components/site/Unikat";
import SectorSwitcher from "@/components/SectorSwitcher";
import SiteChat from "@/components/SiteChat";
import { SITE_URL } from "@/lib/siteurl";


export const metadata: Metadata = {
  title: `Berufe — ${BRAND.name}`,
  description:
    "Stundello ist für jeden Beruf gemacht, der draußen arbeitet — mit Schwerpunkt Reinigung: Putzpläne je Objekt, Rundgänge mit Foto-Bericht, Zeiten ohne Zettel.",
  alternates: { canonical: "/berufe" },
  openGraph: {
    type: "website",
    url: "/berufe",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Berufe — ${BRAND.name}`,
    description: "Für jeden Beruf gemacht — Schwerpunkt Reinigung.",
    images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/berufe`,
  name: `Berufe — ${BRAND.name}`,
  url: `${SITE_URL}/berufe`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

const KARTEN: { t: string; p: string; u: UnikatName }[] = [
  { t: "Handwerk", p: "Baustellen und Kundentermine planen, Zeiten je Auftrag festhalten.", u: "stufen" },
  { t: "Pflege", p: "Touren und Schichten im Blick, Zeiten ohne Zettel.", u: "kreuz" },
  { t: "Bau", p: "Kolonnen einteilen, Start und Ende am Einsatzort.", u: "kristall" },
  { t: "Garten & Landschaft", p: "Wechselnde Objekte, feste Teams, klare Wochenpläne.", u: "bogen" },
  { t: "Gastronomie", p: "Schichten planen, Pausen getrennt erfasst.", u: "scheiben" },
  { t: "Hausmeister", p: "Rundgänge je Objekt, Aufgaben mit Foto abhaken.", u: "fenster" },
  { t: "Sicherheit", p: "Wer steht wann wo: Einsatzorte und Zeiten im Protokoll.", u: "ringe" },
  { t: "Lieferdienste", p: "Touren starten mit einem Klick, Stundenzettel am Monatsende.", u: "sonne" },
  { t: "Praxen & Büros", p: "Dienstplan und Abwesenheiten für kleine Teams.", u: "kugel" },
];

export default function BerufePage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <div className="sbn brf">
          <SbnKopf h1={<>Für jeden Beruf gemacht. <span className="mpn-soft">Schwerpunkt Reinigung.</span></>} text="Überall, wo Teams an wechselnden Orten arbeiten. Am tiefsten ausgebaut ist Stundello für Reinigungsbetriebe.">
            <Link prefetch={false} href="/register?von=berufe" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Kostenlos starten</Link>
            <Link prefetch={false} href="/reinigung" className="sbn-link">Stundello für Reinigung</Link>
          </SbnKopf>

          <section className="sbn-sek sbn-los brf-rein">
            <div className="brf-rein-tx">
              <Unikat name="tropfen" size={44} />
              <div>
                <h2>Reinigung, unser Schwerpunkt.</h2>
                <p>Putzpläne je Objekt, Rundgänge mit Foto-Bericht, Zeiten ohne Zettel.</p>
              </div>
            </div>
            <div className="sbn-acts">
              <Link prefetch={false} href="/reinigung" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Zur Reinigung</Link>
              <Link prefetch={false} href="/gebaeudereinigung" className="sbn-link">Gebäudereinigung</Link>
            </div>
          </section>

          <section className="sbn-sek">
            <h2>So sieht es in deiner Branche aus.</h2>
            <div className="brf-wechsel"><SectorSwitcher /></div>
          </section>

          <section className="sbn-sek">
            <h2>Weitere Berufe. <span className="mpn-soft">Gleiche App.</span></h2>
            <div className="sbn-k3">
              {KARTEN.map((k) => (
                <article key={k.t} className="sbn-karte">
                  <Unikat name={k.u} size={44} />
                  <h3>{k.t}</h3>
                  <p>{k.p}</p>
                </article>
              ))}
            </div>
          </section>
          <SbnMehr links={[["/funktionen", "Alle Funktionen"], ["/preise", "Preise"], ["/ablauf", "So funktioniert es"]]} />
        </div>
        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
