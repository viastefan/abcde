import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { PROVIDER } from "@/lib/anbieter";
import { Kopf, Mehr, Seite, seite as s } from "@/components/neu/Seite";
import SeitenLd from "@/components/site/SeitenLd";

export const metadata: Metadata = {
  title: `Impressum — ${BRAND.name}`,
  description: "Impressum von Stundello: Anbieter, Anschrift und Kontakt der Software für Schichtplanung und Zeiterfassung in der Gebäudereinigung.",
  alternates: { canonical: "/impressum" },
  robots: { index: true, follow: true },
};

const incomplete = !PROVIDER.street || !PROVIDER.email;

export default function ImpressumPage() {
  return (
    <Seite schluss={false}>
      <SeitenLd pfad="/impressum" name="Impressum" />
      <Kopf h1="Impressum" satz="Angaben gemäß § 5 DDG." />
      <section className={s.text}>
        <div className={s.angaben}>
          <article><h2>Anbieter</h2><p>{PROVIDER.name} ({PROVIDER.brand}){PROVIDER.street ? <><br />{PROVIDER.street}<br />{PROVIDER.zipCity}</> : null}</p></article>
          <article>
            <h2>Kontakt</h2>
            <p>
              {PROVIDER.email ? <>E-Mail: <a href={`mailto:${PROVIDER.email}`}>{PROVIDER.email}</a><br /></> : null}
              {PROVIDER.phone ? <>Telefon: {PROVIDER.phone}</> : null}
              {!PROVIDER.email && !PROVIDER.phone ? "Der schnellste Weg zu uns ist der Chat auf dieser Website. Stefan und Ramon antworten persönlich." : null}
            </p>
          </article>
          <article><h2>Verantwortlich für den Inhalt</h2><p>{PROVIDER.name} (Anschrift wie oben), gemäß § 18 Abs. 2 MStV.</p></article>
        </div>
        {incomplete ? <p className={s.fussnote}>Hinweis: Die vollständigen Anbieterangaben (Anschrift und Kontakt) werden gerade ergänzt und stehen dann an dieser Stelle.</p> : null}
        <Mehr links={[["/kontakt", "Kontakt"], ["/datenschutz", "Datenschutz"], ["/agb", "AGB"]]} />
      </section>
    </Seite>
  );
}
