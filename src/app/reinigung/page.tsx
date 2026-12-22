import SiteBento from "@/components/site/SiteBento";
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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Hero — KEIN Kicker/Label über der Headline (Stefans Regel,
          12.12.2026): Die Zielgruppe steht in Titel/Meta und im
          Fließtext, nicht als Chip über der H1. */}
      <section className="flex flex-col items-start pt-14 text-left sm:pt-20">
        <h1 className="max-w-4xl text-[40px] font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
          <span className="block">Geplant. Gestartet.</span>
          <span className="block">Nachgewiesen.</span>
        </h1>
        <p className="mt-6 max-w-xl text-[17px] leading-[1.55] text-soft">
          Putzpläne, Rundgänge und Zeiten — eine App für deinen ganzen Betrieb, vom ersten Objekt
          bis zum Stundenzettel.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-3">
          <Link
            href="/register?von=reinigung"
            className="site-btn inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition"
          >
            Kostenlos starten
          </Link>
        </div>

        {/* Bühne OHNE eigene Farbfläche (Abschnitts-Regel, 12.12.2026,
            17:10 Uhr): Die Screens stehen auf dem Seiten-Grund wie auf
            der Startseite — kein abgesetztes Farbfeld. */}
        {/* 19.12.2026: oben die echte App als Film statt alter Screenshots. */}
        <figure className="mt-12 overflow-hidden rounded-card sm:mt-16">
          <video className="block aspect-video w-full object-cover" autoPlay muted loop playsInline preload="metadata" poster="/media/serie/desktop/schicht-desktop-neu-poster.jpg" aria-label="Stundello am Desktop: Schicht starten, Objekt und Plan">
            <source src="/media/serie/desktop/schicht-desktop-neu-m.mp4" type="video/mp4" media="(max-width: 860px)" />
            <source src="/media/serie/desktop/schicht-desktop-neu.mp4" type="video/mp4" />
          </video>
        </figure>
        <div className="mt-3" />
        {/* Foto-Band: Reinigung im Einsatz (Foto aus public/photos, Nachweis in CREDITS.md) */}
        <figure className="overflow-hidden rounded-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/photos/boden-reinigung-1.jpg"
            alt="Zwei Putzfeen reinigen den Boden eines Wohnraums"
            width={1600}
            height={1067}
            className="aspect-[16/10] w-full object-cover sm:aspect-[21/9]"
            loading="lazy"
          />
        </figure>
      </section>

      {/* Die vier Stücke für Reinigung */}
      <section className="un py-16 sm:py-24">
        <h2>
          Gebaut für den Reinigungs-Alltag.
        </h2>
        <div className="rg-grid">
          {blocks.map((b) => (
            <article key={b.title} className="un-karte">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/icons3d/bunt/${b.ic}.png`} alt="" width={48} height={48} loading="lazy" className="rg-ic" />
              <h3>{b.title}</h3>
              <p>{b.text}</p>
            </article>
          ))}
          <article className="un-karte rg-lohn">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons3d/bunt/geld.png" alt="" width={48} height={48} loading="lazy" className="rg-ic" />
            <h3>Stundenzettel &amp; Lohn-Export</h3>
            <p>Zeiten stehen automatisch im Stundenzettel. Der Lohn-Export mit Zuschlägen bereitet alles fürs Lohnbüro vor, aufgeschlüsselt und versandfertig.</p>
          </article>
        </div>
      </section>

      <div className="bt-innen"><SiteBento /></div>

      {/* Wechsel-Band — seit 12.12.2026 (17:10 Uhr) ohne eigene
          Fläche: Abschnitt folgt dem Theme-Grund. */}
      <section>
        <h2 className="max-w-3xl">
          Bisher ein anderes Tool im Einsatz?
        </h2>
        <p className="mt-5 max-w-2xl text-soft">
          Schick uns deinen heutigen Plan. Im Wechsel-Check zeigen wir dir, wie er in Stundello aussieht,
          und richten die ersten Objekte mit dir ein. Kostenlos.
        </p>
        <Link href="/wechsel" className="site-link mt-7 inline-block text-[18px] font-bold">
          So läuft der Wechsel →
        </Link>
      </section>

      <CtaBand
        title="Dein Betrieb. Ohne Zettel."
        text="Objekt anlegen, Putzplan setzen, Team einladen — der Rest läuft von selbst."
      />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
