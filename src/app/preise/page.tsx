import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import BookCall from "@/components/BookCall";
import { TARIFE, TEAM_PREIS_EUR_PRO_PERSON, ULTRA_NEUKUNDEN_RABATT_PROZENT, ULTRA_PREIS_EUR_PRO_PERSON, euro, ultraAktionspreis } from "@/lib/tarif";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Preise — kostenlos starten, ohne Demo — ${BRAND.name}`,
  description:
    "Schifta startet kostenlos — direkt im Browser, ohne Demo-Gespräch und ohne Kreditkarte. Plus 148 € und Ultra 899 € im Monat, für Neukunden aktuell 20 % günstiger.",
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

      <section className="mt-16 grid gap-4 sm:mt-20 lg:grid-cols-3">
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

        {/* Plus und Ultra — Preise aus lib/tarif.ts (Stefan, 13.12.2026). */}
        {(["team", "ultra"] as const).map((id) => (
          <article key={id} className={`rounded-card p-8 sm:p-10 ${id === "ultra" ? "bg-ink text-white" : "bg-fill"}`}>
            <h2 className="text-3xl font-bold tracking-tight">Schifta {TARIFE[id].name}</h2>
            <p className={`mt-3 text-[16px] leading-[1.55] ${id === "ultra" ? "text-white/75" : "text-soft"}`}>{TARIFE[id].claim}</p>
            {/* Neukunden-Aktion Ultra (Stefan, 13.12.2026): −20 %, Preis bleibt gesichert. */}
            {id === "ultra" && ULTRA_NEUKUNDEN_RABATT_PROZENT && ULTRA_PREIS_EUR_PRO_PERSON !== null && (
              <p className="mt-6 inline-flex h-9 items-center rounded-full bg-white/15 px-3.5 text-[14.5px] font-semibold text-white">
                −{ULTRA_NEUKUNDEN_RABATT_PROZENT} % für Neukunden
              </p>
            )}
            <p className={`${id === "ultra" && ULTRA_NEUKUNDEN_RABATT_PROZENT ? "mt-4" : "mt-8"} flex flex-wrap items-baseline gap-x-3 gap-y-1`}>
              <span className="text-[52px] font-extrabold leading-none tracking-[-0.04em]">
                {id === "ultra"
                  ? euro(ultraAktionspreis() ?? 0)
                  : `${TEAM_PREIS_EUR_PRO_PERSON?.toLocaleString("de-DE")} €`}
              </span>
              {id === "ultra" && ULTRA_NEUKUNDEN_RABATT_PROZENT && ULTRA_PREIS_EUR_PRO_PERSON !== null && (
                <span className="text-[22px] font-bold text-white/55 line-through decoration-2">{euro(ULTRA_PREIS_EUR_PRO_PERSON)}</span>
              )}
              <span className={`text-[16px] font-semibold ${id === "ultra" ? "text-white/75" : "text-soft"}`}>im Monat</span>
            </p>
            {id === "ultra" && ULTRA_NEUKUNDEN_RABATT_PROZENT && (
              <p className="mt-2 text-[15px] font-medium text-white/70">Beim ersten Wechsel zu Ultra gesichert, auch nach der Aktion.</p>
            )}
            <ul className="mt-8 flex flex-col gap-3">
              {TARIFE[id].features.map((f) => (
                <li key={f} className="flex items-start gap-3 text-[15px] font-medium">
                  <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${id === "ultra" ? "bg-white text-ink" : "bg-ink text-white"}`}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M4 12.5l5 5L20 6.5" />
                    </svg>
                  </span>
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-10 flex flex-wrap gap-3">
              <Link
                href="/register"
                className={`rounded-full px-7 py-3 text-[15px] font-semibold transition ${id === "ultra" ? "bg-white text-ink hover:bg-white/85" : "bg-ink text-white hover:bg-ink/85"}`}
              >
                Kostenlos starten
              </Link>
              <BookCall
                direct
                label="Erstgespräch buchen"
                className={`rounded-full px-7 py-3 text-[15px] font-semibold transition ${id === "ultra" ? "bg-white/10 text-white hover:bg-white/20" : "bg-paper text-ink hover:bg-paper/70"}`}
              />
            </div>
          </article>
        ))}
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
              Kostenlos starten, Plus für 148 € und Ultra für 899 € im Monat, für Neukunden aktuell mit 20 % Rabatt — offen, ohne Verkaufsgespräch.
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
