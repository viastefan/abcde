import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Preise — kostenlos starten, ohne Demo — ${BRAND.name}`,
  description:
    "Schifta startet kostenlos — direkt im Browser, ohne Demo-Gespräch und ohne Kreditkarte. Die Team-Preise werden hier offen stehen, sobald sie gelten.",
  alternates: { canonical: "/preise" },
  openGraph: {
    type: "website",
    url: "/preise",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Preise — ${BRAND.name}`,
    description:
      "Kein Verkaufsgespräch, kein Kleingedrucktes: Schifta startet kostenlos, der Rest steht hier offen.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const included = [
  "Firma anlegen und Team einladen",
  "Start mit Standort, Pausen inklusive",
  "Pläne, Kalender und Aufgaben",
  "Fälschungssicheres Protokoll",
  "Direkt im Browser — ohne Download",
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/preise`,
  name: `Preise — ${BRAND.name}`,
  url: `${SITE_URL}/preise`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

export default function PreisePage() {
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
            Kostenlos starten. <span className="text-faint">Ohne Demo-Gespräch.</span>
          </>
        }
        text="Bei anderen buchst du erst eine Demo und erfährst den Preis im Verkaufsgespräch. Bei Schifta legst du direkt los — und der Preis steht hier, offen für alle."
      />

      <section className="mt-16 grid gap-4 sm:mt-20 lg:grid-cols-2">
        {/* Kostenlos starten */}
        <article className="rounded-card bg-primary-faint p-8 sm:p-10">
          <h2 className="text-3xl font-bold tracking-tight">Kostenlos</h2>
          <p className="mt-3 text-[16px] leading-[1.55] text-soft">
            Der Einstieg kostet nichts — keine Kreditkarte, kein Verkaufsgespräch, keine Wartezeit.
          </p>
          <ul className="mt-8 flex flex-col gap-3">
            {included.map((i) => (
              <li key={i} className="flex items-center gap-3 text-[15px] font-medium">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-white">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 12.5l5 5L20 6.5" />
                  </svg>
                </span>
                {i}
              </li>
            ))}
          </ul>
          <Link
            href="/register"
            className="mt-10 inline-block rounded-full bg-primary px-8 py-3.5 text-[15px] font-semibold text-white transition hover:bg-primary/85"
          >
            Kostenlos starten
          </Link>
        </article>

        {/* Team-Preis — offene Lücke, ehrlich markiert (Preis-Entscheidung steht noch aus) */}
        <article className="rounded-card bg-fill p-8 sm:p-10">
          <h2 className="text-3xl font-bold tracking-tight">Für Teams</h2>
          <p className="mt-3 text-[16px] leading-[1.55] text-soft">
            Die Team-Preise sind noch nicht festgelegt. Sobald sie gelten, stehen sie genau hier —
            offen, ohne dass du dafür ein Gespräch führen musst.
          </p>
          <p className="mt-8 rounded-card bg-paper p-6 text-[15px] font-medium leading-[1.55]">
            Wir zeigen keine Preise, die nicht gelten. Bis dahin gilt: kostenlos starten und alles
            in Ruhe testen.
          </p>
          <p className="mt-8">
            <Link
              href="/faq"
              className="text-[15px] font-semibold text-primary transition hover:text-primary/75"
            >
              Fragen zu Kosten & Einstieg →
            </Link>
          </p>
        </article>

        {/* Ultra — Auto-Einteilung, ehrlich ohne Preis (Entscheidung
            offen). Karte im Theme-Fill wie die übrigen Tarif-Karten.
            Spannt auf großen Screens beide Spalten — sonst stünde sie
            verwaist in einer halben Zeile (Audit 12.12.2026). */}
        <article className="rounded-card bg-fill p-8 sm:p-10 lg:col-span-2">
          <h2 className="text-3xl font-bold tracking-tight">Schifta Ultra</h2>
          <p className="mt-3 text-[16px] leading-[1.55] text-soft">
            Der Plan entsteht von selbst: Die Auto-Einteilung mischt die Verfügbarkeiten deines
            Teams, erstellt die Einsätze automatisch und schiebt bei Ausfällen den Nächsten nach,
            der kann.
          </p>
          <p className="mt-8 rounded-card bg-paper p-6 text-[15px] font-medium leading-[1.55]">
            Auch der Ultra-Preis ist noch nicht festgelegt — er steht hier, sobald er gilt.
            Keine erfundenen Zahlen.
          </p>
        </article>
      </section>

      {/* Updates & Fortentwicklung — eigenes grosses Verkaufs-Thema
          im Tarif-Bereich (Stefan, 23:47 Uhr): In JEDEM Tarif
          enthalten, Apple-Stil, wenig Text. Seit 12.12.2026 (17:10 Uhr)
          ohne eigene Fläche — Abschnitt folgt dem Theme-Grund. */}
      <section className="mt-20 sm:mt-24">
        <h2 className="text-3xl font-bold leading-[1.08] tracking-[-0.02em] sm:text-5xl">
          Wird jeden Monat besser.
        </h2>
        <p className="mt-4 max-w-xl text-[16px] leading-[1.55] text-soft sm:text-[17px]">
          Laufende Updates und die Fortentwicklung sind in jedem Tarif enthalten.
          Kein Aufpreis, kein Neukauf — Schifta wächst einfach mit.
        </p>
      </section>

      {/* Ehrlicher Preis-Kontext */}
      <section className="mt-20 border-t border-divider pt-14 sm:mt-24">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Der Preis-Kontext, ehrlich.</h2>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          <article className="rounded-card bg-fill p-7">
            <h3 className="text-section font-bold tracking-tight">Schifta</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Kostenlos starten, direkt selbst einrichten — der Team-Preis wird hier offen gezeigt.
            </p>
          </article>
          <article className="rounded-card bg-fill p-7">
            <h3 className="text-section font-bold tracking-tight">PlanD</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Preis nur auf Anfrage — du erfährst ihn erst nach einer Demo.
            </p>
          </article>
          <article className="rounded-card bg-fill p-7">
            <h3 className="text-section font-bold tracking-tight">Mendato</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Pakete ab 99&nbsp;€ im Monat (für bis zu 15 Reinigungskräfte).
            </p>
          </article>
        </div>
        <p className="mt-8">
          <Link
            href="/vergleich"
            className="text-[15px] font-semibold text-primary transition hover:text-primary/75"
          >
            Zum ausführlichen Vergleich →
          </Link>
        </p>
      </section>

      <CtaBand
        title="Erst testen. Dann entscheiden."
        text="Dein erster Putzplan steht in wenigen Minuten — kostenlos und ohne Gespräch."
      />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
