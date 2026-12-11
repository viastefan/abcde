import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { GarantieParagraphen, GarantieSiegel, Marker } from "@/components/Garantie";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Sicherheit & Prüfsicherheit — ${BRAND.name}`,
  description:
    "Schiftas Arbeitsprotokoll ist fälschungssicher: Hash-Kette, Prüf-ID auf jedem Bericht, Änderungen für immer sichtbar. Dazu DSGVO, Standort nur beim Schichtstart und Daten-Hosting in Frankfurt.",
  alternates: { canonical: "/sicherheit" },
  openGraph: {
    type: "website",
    url: "/sicherheit",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Sicherheit & Prüfsicherheit — ${BRAND.name}`,
    description:
      "Jede nachträgliche Änderung bleibt für immer sichtbar. So schützt Schifta deinen Nachweis.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const chain = [
  {
    nr: "1",
    title: "Jeder Eintrag zählt",
    text: "Start, Pause, Foto, Bericht — jeder Eintrag im Protokoll bekommt eine eigene Prüfsumme.",
  },
  {
    nr: "2",
    title: "Die Kette schließt sich",
    text: "Jede Prüfsumme enthält die des vorherigen Eintrags. Wer einen Eintrag verändert, bricht alle folgenden.",
  },
  {
    nr: "3",
    title: "Der Bruch wird sichtbar",
    text: "Die Prüfung läuft in der App: „Kette geprüft — lückenlos“ oder exakt die Stelle, an der sie reißt.",
  },
];

const points = [
  {
    title: "Prüf-ID auf jedem Bericht",
    text: "Jeder Kunden-Bericht trägt seine Prüf-ID — dein Auftraggeber kann den Nachweis jederzeit zuordnen.",
  },
  {
    title: "Änderungs-Historie offen",
    text: "Wer was wann geändert hat, steht im Protokoll — für Admins einsehbar, nicht löschbar.",
  },
  {
    title: "Standort nur beim Schichtstart",
    text: "Der Ort wird im Moment des Schichtstarts erfasst, als Nachweis. Live-Standort gibt es nur, wenn eine Kraft ihn für ihre Schicht selbst freigibt — und nur, solange ihre Schicht läuft.",
  },
  {
    title: "Daten in Frankfurt",
    text: "Dateien und Exporte werden in Frankfurt am Main gespeichert — in der EU, unter DSGVO.",
  },
  {
    title: "Deine Daten gehören dir",
    text: "In den Einstellungen siehst du, was gespeichert ist, lädst alles als Datei herunter oder löschst dein Konto.",
  },
  {
    title: "Zugriff nach Rollen",
    text: "Admins sehen ihre Firma, Kräfte ihre Schichten, Auftraggeber nur ihre Objekte — mehr nicht.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/sicherheit`,
  name: `Sicherheit & Prüfsicherheit — ${BRAND.name}`,
  url: `${SITE_URL}/sicherheit`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

export default function SicherheitPage() {
  return (
    <div className={siteScopeClass}>
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <PageHero
        title={
          <>
            Nachweis, der hält. <span className="text-faint">Auch später noch.</span>
          </>
        }
        text="Ein Stundenzettel lässt sich nachträglich ändern — Schiftas Protokoll nicht unbemerkt. Jeder Eintrag ist in eine Prüfkette eingehängt, die jede Veränderung verrät."
      />

      {/* Hash-Kette in drei Schritten */}
      <section className="mt-20 border-t border-divider pt-14 sm:mt-24">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">So funktioniert die Kette.</h2>
        <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {chain.map((s) => (
            <div key={s.nr} className="border-t-2 border-inkfix pt-6">
              <p className="text-[15px] font-bold tabular-nums text-faint">{s.nr}</p>
              <h3 className="mt-3 text-headline font-bold tracking-tight">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-soft">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Garantie */}
      <section className="relative mt-16 overflow-hidden rounded-card bg-inkfix p-8 text-paperfix sm:mt-20 sm:p-12">
        <GarantieSiegel tone="light" className="pointer-events-none absolute -right-14 -top-8 w-[300px] rotate-12 sm:w-[380px]" />
        <div className="relative">
          <p className="max-w-3xl text-2xl font-bold leading-[1.25] tracking-tight sm:text-4xl">
            Unsere Garantie: Dein Arbeitsprotokoll ist fälschungssicher —{" "}
            <Marker>jede nachträgliche Änderung bleibt für immer sichtbar.</Marker>
          </p>
          <p className="mt-5 max-w-2xl text-[15px] leading-[1.55] text-paperfix/70">
            Das Schild „Fälschungssicher protokolliert“ steht im Protokoll deiner App und auf jedem
            Bericht, den deine Kunden bekommen.
          </p>
        </div>
      </section>

      {/* Garantie im Wortlaut — die Paragraphen (§ 1–§ 4) */}
      <section className="mt-20 border-t border-divider pt-14 sm:mt-24">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Die Garantie im Wortlaut.</h2>
        <p className="mt-3 max-w-xl text-[15.5px] font-medium leading-[1.6] text-soft">
          Vier kurze Klauseln — und nur das, was die Technik wirklich leistet.
        </p>
        <div className="mt-10">
          <GarantieParagraphen />
        </div>
      </section>

      {/* Die Punkte */}
      <section className="mt-20 border-t border-divider pt-14 sm:mt-24">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Und alles drumherum.</h2>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {points.map((p) => (
            <article key={p.title} className="rounded-card p-7 ring-1 ring-line">
              <h3 className="text-section font-bold tracking-tight">{p.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-soft">{p.text}</p>
            </article>
          ))}
        </div>
        <p className="mt-10 flex flex-wrap gap-x-8 gap-y-3">
          <Link
            href="/datenschutz"
            className="text-[15px] font-semibold text-primary transition hover:text-primary/75"
          >
            Datenschutz im Detail →
          </Link>
          <Link
            href="/funktionen"
            className="text-[15px] font-semibold text-primary transition hover:text-primary/75"
          >
            Protokoll & Berichte in den Funktionen →
          </Link>
        </p>
      </section>

      <CtaBand
        title="Dein Nachweis. Unverrückbar."
        text="Kostenlos starten — dein erstes fälschungssicheres Protokoll entsteht mit der ersten Schicht."
      />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
