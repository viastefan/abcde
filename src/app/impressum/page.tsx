import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";

export const metadata: Metadata = {
  title: `Impressum — ${BRAND.name}`,
  description: "Impressum von Stundello: Anbieter, Anschrift und Kontakt der Software für Schichtplanung und Zeiterfassung in der Gebäudereinigung.",
  alternates: { canonical: "/impressum" },
  robots: { index: true, follow: true },
};

/**
 * Anbieter-Daten — ENTWURF (12.12.2026): mit den Daten aus dem
 * forma.si-Impressum vorbefüllt (gleiche Person/gleicher Inhaber),
 * damit Stefan nur noch bestätigen muss. Bis zu seiner Bestätigung
 * gilt die Position als „wartet auf Bestätigung" — NICHT als
 * abgeschlossen. Werte hier an EINER Stelle pflegen.
 */
const PROVIDER = {
  name: "Stefan Dirnberger",
  brand: "Forma SI",
  street: "Lindenstraße 15",
  zipCity: "84036 Kumhausen",
  email: "stefandirnberger@viawen.com",
  phone: "0163 7044875",
} as const;

const incomplete = !PROVIDER.street || !PROVIDER.email;

export default function ImpressumPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
    <main className="legal-main mx-auto w-full max-w-3xl px-4 sm:px-6">
        <SeitenLd pfad="/impressum" name="Impressum" />

      <PageHero title="Impressum" text="Angaben gemäß § 5 DDG." />

      <section className="mt-10 w-full sm:mt-14">
        <h2 className="text-2xl font-bold tracking-tight">Anbieter</h2>
        <p className="mt-4 text-[16px] leading-[1.65] text-soft">
          {PROVIDER.name} ({PROVIDER.brand})
          {PROVIDER.street ? (
            <>
              <br />
              {PROVIDER.street}
              <br />
              {PROVIDER.zipCity}
            </>
          ) : null}
        </p>

        <h2 className="mt-12 text-2xl font-bold tracking-tight">Kontakt</h2>
        <p className="mt-4 text-[16px] leading-[1.65] text-soft">
          {PROVIDER.email ? (
            <>
              E-Mail: {PROVIDER.email}
              <br />
            </>
          ) : null}
          {PROVIDER.phone ? <>Telefon: {PROVIDER.phone}</> : null}
          {!PROVIDER.email && !PROVIDER.phone ? (
            <>
              Der schnellste Weg zu uns ist der Chat auf dieser Website — Stefan und Ramon
              antworten persönlich.
            </>
          ) : null}
        </p>

        <h2 className="mt-12 text-2xl font-bold tracking-tight">
          Verantwortlich für den Inhalt
        </h2>
        <p className="mt-4 text-[16px] leading-[1.65] text-soft">
          {PROVIDER.name} (Anschrift wie oben), gemäß § 18 Abs. 2 MStV.
        </p>

        {incomplete ? (
          <p className="mt-12 rounded-card bg-fill p-6 text-[14px] font-medium leading-[1.55] text-soft">
            Hinweis: Die vollständigen Anbieterangaben (Anschrift und Kontakt) werden gerade
            ergänzt und stehen dann an dieser Stelle.
          </p>
        ) : null}
      </section>

      <div className="mt-20">
        <SiteFooter />
      </div>
    </main>
    <SiteChat />
    </div>
  );
}
