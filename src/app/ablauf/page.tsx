import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import InstallButton from "@/components/InstallButton";
import SiteChat from "@/components/SiteChat";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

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
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

/** Die drei Ablauf-Schritte — bis 12.12.2026 Sektion der Startseite,
    mit dem 6-Abschnitte-Schnitt (Nr. 117) hierher gezogen. */
const steps = [
  {
    nr: "1",
    title: "Schicht starten",
    text: "Ein Tipp am Einsatzort: Zeit + Standort erfasst.",
  },
  {
    nr: "2",
    title: "Arbeiten",
    text: "Pausen, Momente, Aufgaben — in der Session.",
  },
  {
    nr: "3",
    title: "Fertig",
    text: "Dokumentiert. Versandbereit. Rechnung aus den Stunden.",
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
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <PageHero
        title="So funktioniert es."
        text="Drei Schritte — vom ersten Tipp am Einsatzort bis zur Rechnung aus den Stunden."
      />

      <section className="mt-16 sm:mt-20">
        <div className="grid gap-10 md:grid-cols-3 md:gap-8">
          {steps.map((s) => (
            <div key={s.nr} className="border-t-2 border-ink pt-6">
              <p className="text-[15px] font-bold tabular-nums text-faint">{s.nr}</p>
              <h2 className="mt-3 text-headline font-bold tracking-tight">{s.title}</h2>
              <p className="mt-2 text-[17px] leading-[1.5] text-soft">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Loslegen — bis 12.12.2026 Sektion der Startseite (Nr. 117). */}
      <section className="mt-20 border-t border-divider pt-14 sm:mt-24">
        <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Loslegen statt Demo buchen.
        </h2>
        <p className="mt-4 max-w-xl text-[17px] leading-[1.5] text-soft">
          Kein Verkaufsgespräch, keine Wartezeit: Schifta startet kostenlos im Browser.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-2.5">
          <Link
            href="/register"
            className="rounded-full bg-primary px-5 py-2.5 text-[15px] font-semibold text-white transition hover:bg-primary/85"
          >
            Kostenlos starten
          </Link>
          <InstallButton variant="card" />
        </div>
      </section>

      <CtaBand />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
