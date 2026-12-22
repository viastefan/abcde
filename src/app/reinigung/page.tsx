import SiteBento from "@/components/site/SiteBento";
import { SbnKopf, SbnMehr } from "@/components/site/SeitenTeile";
import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { SITE_URL } from "@/lib/siteurl";


export const metadata: Metadata = {
  title: `Für Reinigungsbetriebe — ${BRAND.name}`,
  description:
    "Stundello für Reinigungsbetriebe: Putzpläne je Objekt, Rundgänge mit Foto-Bericht, Kontrollen durch Auftraggeber, Stundenzettel ohne Zettelwirtschaft. Kostenlos starten.",
  alternates: { canonical: "/reinigung" },
  openGraph: {
    type: "website",
    url: "/reinigung",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Für Reinigungsbetriebe — ${BRAND.name}`,
    description:
      "Putzpläne, Rundgänge, Zeiten — eine App für deinen ganzen Reinigungsbetrieb.",
    images: [{ url: "/og-stundello.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const blocks = [
  {
    ic: "kalender",
    title: "Putzpläne je Objekt",
    text: "Einmal anlegen, was wann wo geputzt wird — die Einsätze und Aufgaben entstehen von selbst, Woche für Woche.",
  },
  {
    ic: "rundgang",
    title: "Rundgang mit Foto-Bericht",
    text: "Objekt ablaufen, Bereiche abhaken, Fotos dazu — der fertige Bericht geht an dich und auf Wunsch an den Kunden.",
  },
  {
    ic: "kontrolle",
    title: "Auftraggeber kontrollieren mit",
    text: "Deine Kunden sehen ihre Objekte und dokumentieren eigene Kontrollen — Qualität wird sichtbar, statt behauptet.",
  },
  {
    ic: "wischmop",
    title: "Fast ohne Text für die Putzfeen",
    text: "Ein Hinweis zum Schichtstart, ein Klick zum Starten. Kein Handbuch, keine Schulung, keine Zettel.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/reinigung`,
      name: `Für Reinigungsbetriebe — ${BRAND.name}`,
      url: `${SITE_URL}/reinigung`,
      inLanguage: "de",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#app` },
    },
    {
      "@type": "Service",
      name: "Schichtplanung und Zeitnachweis für Reinigungsbetriebe",
      serviceType: "BusinessApplication",
      provider: { "@id": `${SITE_URL}/#organization` },
      areaServed: "DE",
      audience: { "@type": "BusinessAudience", audienceType: "Gebäudereinigung" },
    },
  ],
};

export default function ReinigungPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <div className="sbn">
          <SbnKopf h1={<>Geplant. Gestartet. Nachgewiesen.</>} text="Putzpläne, Rundgänge und Zeiten: eine App für deinen ganzen Betrieb, vom ersten Objekt bis zum Stundenzettel.">
            <Link href="/register?von=reinigung" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Kostenlos starten</Link>
            <Link href="/ablauf" className="sbn-link">So funktioniert es</Link>
          </SbnKopf>

          <figure className="rgn-buehne">
            <i className="mu mu-himmel" aria-hidden />
            <video autoPlay muted loop playsInline preload="none" poster="/media/serie/desktop/schicht-desktop-neu-poster.jpg">
              <source src="/media/serie/desktop/schicht-desktop-neu-m.mp4" type="video/mp4" media="(max-width: 860px)" />
              <source src="/media/serie/desktop/schicht-desktop-neu.mp4" type="video/mp4" />
            </video>
          </figure>

          <section className="sbn-sek">
            <h2>Gebaut für den Reinigungs-Alltag.</h2>
            <div className="sbn-k3 rgn-k">
              {blocks.map((b) => (
                <article key={b.title} className="sbn-karte">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/icons3d/${b.ic}.png`} alt="" width={48} height={48} loading="lazy" />
                  <h3>{b.title}</h3>
                  <p>{b.text}</p>
                </article>
              ))}
              <article className="sbn-karte rgn-breit">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons3d/geld.png" alt="" width={48} height={48} loading="lazy" />
                <h3>Stundenzettel &amp; Lohn-Export</h3>
                <p>Zeiten stehen automatisch im Stundenzettel. Der Lohn-Export mit Zuschlägen bereitet alles fürs Lohnbüro vor, aufgeschlüsselt und versandfertig.</p>
              </article>
            </div>
          </section>

          <div className="bt-innen"><SiteBento /></div>

          <figure className="rgn-foto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/photos/team-eingang.webp" alt="Zwei Putzfeen kommen gut gelaunt am Objekt an, eine mit dem Handy in der Hand" width={1344} height={756} loading="lazy" decoding="async" />
          </figure>

          <section className="sbn-sek sbn-los">
            <div>
              <h2>Bisher ein anderes Tool im Einsatz?</h2>
              <p>Schick uns deinen heutigen Plan. Im Wechsel-Check zeigen wir dir, wie er in Stundello aussieht, und richten die ersten Objekte mit dir ein. Kostenlos.</p>
            </div>
            <div className="sbn-acts">
              <Link href="/wechsel" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">So läuft der Wechsel</Link>
              <Link href="/vergleich" className="sbn-link">Zum Vergleich</Link>
            </div>
          </section>
          <SbnMehr links={[["/gebaeudereinigung", "Gebäudereinigung"], ["/sicherheit", "Sicherheit und Garantie"], ["/preise", "Preise"]]} />
        </div>
        <CtaBand title="Dein Betrieb. Ohne Zettel." text="Objekt anlegen, Putzplan setzen, Team einladen — der Rest läuft von selbst." />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
