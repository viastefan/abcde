import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SectorSwitcher from "@/components/SectorSwitcher";
import SiteChat from "@/components/SiteChat";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Berufe — ${BRAND.name}`,
  description:
    "Schifta ist für jeden Beruf gemacht, der draußen arbeitet — mit Schwerpunkt Reinigung: Putzpläne je Objekt, Rundgänge mit Foto-Bericht, Zeiten ohne Zettel.",
  alternates: { canonical: "/berufe" },
  openGraph: {
    type: "website",
    url: "/berufe",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Berufe — ${BRAND.name}`,
    description: "Für jeden Beruf gemacht — Schwerpunkt Reinigung.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

/** Branchen-Liste — bis 12.12.2026 Sektion der Startseite,
    mit dem 6-Abschnitte-Schnitt (Nr. 117) hierher gezogen. */
const professions = [
  "Reinigung",
  "Handwerk",
  "Pflege",
  "Bau",
  "Garten & Landschaft",
  "Gastronomie",
  "Hausmeister",
  "Sicherheit",
  "Lieferdienste",
  "Praxen & Büros",
];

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

export default function BerufePage() {
  return (
    <div className={siteScopeClass}>
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <PageHero
        title="Für jeden Beruf gemacht."
        text="Überall, wo Teams draußen arbeiten — mit einem klaren Schwerpunkt: Reinigung."
      />

      {/* Foto-Band — echte Fotografie (Pexels, Tima Miroshnichenko —
          Nachweis in BUENDEL-9-WEBSITE.md); bis 12.12.2026 auf der
          Startseite, mit dem Schnitt (Nr. 117) hierher gezogen. */}
      <figure className="mt-14 overflow-hidden rounded-card sm:mt-16">
        <Image
          src="/photos/reinigung-einsatz.jpg"
          alt="Reinigungskraft bei der Glasreinigung in einem hellen Gebäude"
          width={1600}
          height={900}
          className="aspect-[16/10] w-full object-cover sm:aspect-[21/9]"
        />
      </figure>

      {/* Branchen — Reinigung als Schwerpunkt-Karte, Rest als Chips */}
      <section className="mt-16 sm:mt-20">
        <Link
          href="/reinigung"
          className="flex flex-col gap-3 rounded-card bg-primary-faint p-8 transition hover:bg-primary-soft sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-center gap-5">
            <Image
              src="/photos/team-einsatz-fenster.jpg"
              alt="Reinigungskraft bei der Fensterreinigung"
              width={160}
              height={160}
              className="hidden h-24 w-24 shrink-0 rounded-2xl object-cover sm:block"
            />
            <span>
            <span className="block text-headline font-bold tracking-tight">
              Reinigung — unser Schwerpunkt
            </span>
            <span className="mt-1 block max-w-lg text-[17px] leading-[1.5] text-soft">
              Putzpläne je Objekt, Rundgänge mit Foto-Bericht.
            </span>
            </span>
          </span>
          <span className="shrink-0 text-[15px] font-semibold text-primary">
            Schifta für Reinigung →
          </span>
        </Link>
        <div className="mt-12">
          <SectorSwitcher />
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-2.5">
          {professions
            .filter((p) => p !== "Reinigung")
            .map((p) => (
              <span
                key={p}
                className="rounded-full bg-fill px-5 py-2.5 text-[15px] font-semibold text-ink"
              >
                {p}
              </span>
            ))}
        </div>
      </section>

      <CtaBand />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
