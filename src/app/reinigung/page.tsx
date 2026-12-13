import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PhoneShot, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Für Reinigungsbetriebe — ${BRAND.name}`,
  description:
    "Schifta für Reinigungsbetriebe: Putzpläne je Objekt, Rundgänge mit Foto-Bericht, Kontrollen durch Auftraggeber, Stundenzettel ohne Zettelwirtschaft. Kostenlos starten.",
  alternates: { canonical: "/reinigung" },
  openGraph: {
    type: "website",
    url: "/reinigung",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Für Reinigungsbetriebe — ${BRAND.name}`,
    description:
      "Putzpläne, Rundgänge, Zeiten — eine App für deinen ganzen Reinigungsbetrieb.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const blocks = [
  {
    title: "Putzpläne je Objekt",
    text: "Einmal anlegen, was wann wo geputzt wird — die Einsätze und Aufgaben entstehen von selbst, Woche für Woche.",
  },
  {
    title: "Rundgang mit Foto-Bericht",
    text: "Objekt ablaufen, Bereiche abhaken, Fotos dazu — der fertige Bericht geht an dich und auf Wunsch an den Kunden.",
  },
  {
    title: "Auftraggeber kontrollieren mit",
    text: "Deine Kunden sehen ihre Objekte und dokumentieren eigene Kontrollen — Qualität wird sichtbar, statt behauptet.",
  },
  {
    title: "Fast ohne Text für die Kräfte",
    text: "Ein Tipp zum Schichtstart, ein Knopf zum Starten. Kein Handbuch, keine Schulung, keine Zettel.",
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
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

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
        <div className="mt-12 w-full px-6 pb-0 pt-10 sm:mt-16 sm:px-10">
          <div className="mx-auto grid max-w-3xl items-end gap-6 sm:grid-cols-2">
            <PhoneShot
              src="/screens/kalender.png"
              alt="Schifta Monats-Kalender mit Putzplänen je Objekt"
              eager
              className="translate-y-8"
            />
            <PhoneShot
              src="/screens/heute.png"
              alt="Schifta Heute-Ansicht einer Reinigungskraft"
              eager
              className="hidden translate-y-16 sm:block"
            />
          </div>
        </div>
        <div className="mt-24 sm:mt-28" />
        {/* Foto-Band — echte Fotografie (Pexels, Cafer Caner Şavli) */}
        <figure className="mt-12 overflow-hidden rounded-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/photos/reinigung-treppenhaus.jpg"
            alt="Reinigungskraft bei der Arbeit in einem Treppenhaus"
            width={1600}
            height={900}
            className="aspect-[16/10] w-full object-cover sm:aspect-[21/9]"
            loading="lazy"
          />
        </figure>
      </section>

      {/* Die vier Stücke für Reinigung */}
      <section className="border-t border-divider py-16 sm:py-24">
        <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Gebaut für den Reinigungs-Alltag.
        </h2>
        <div className="mt-14 grid gap-4 sm:grid-cols-2">
          {blocks.map((b) => (
            <article key={b.title} className="rounded-card bg-fill p-8">
              <h3 className="text-headline font-bold tracking-tight">{b.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-soft">{b.text}</p>
            </article>
          ))}
        </div>

        <article className="mt-4 rounded-card bg-primary-faint p-8">
          <h3 className="text-headline font-bold tracking-tight">
            Stundenzettel & Lohn-Export
          </h3>
          <p className="mt-2 max-w-2xl text-[15px] leading-[1.55] text-soft">
            Zeiten stehen automatisch im Stundenzettel. Der Lohn-Export mit Zuschlägen bereitet
            alles fürs Lohnbüro vor — aufgeschlüsselt und versandfertig.
          </p>
        </article>
      </section>

      {/* Wechsel-Band — seit 12.12.2026 (17:10 Uhr) ohne eigene
          Fläche: Abschnitt folgt dem Theme-Grund. */}
      <section>
        <h2 className="max-w-3xl">
          Aktuell PlanD im Einsatz?
        </h2>
        <p className="mt-5 max-w-2xl text-soft">
          Schick uns deinen heutigen Plan. Im Wechsel-Check zeigen wir dir, wie er in Schifta aussieht,
          und richten die ersten Objekte mit dir ein. Kostenlos.
        </p>
        <Link href="/vergleich" className="site-link mt-7 inline-block text-[18px] font-bold">
          Schifta und PlanD im Vergleich →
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
