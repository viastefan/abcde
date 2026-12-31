import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { PROVIDER } from "@/lib/anbieter";
import { Kopf, Mehr, Seite, seite as s } from "@/components/neu/Seite";
import Visitenkarte from "@/components/neu/Visitenkarte";
import SeitenLd from "@/components/site/SeitenLd";

export const metadata: Metadata = {
  title: `Impressum — ${BRAND.name}`,
  description: "Impressum von Stundello: Anbieter, Anschrift und Kontakt der Software für Schichtplanung und Zeiterfassung in der Gebäudereinigung.",
  alternates: { canonical: "/impressum" },
  robots: { index: true, follow: true },
};

export default function ImpressumPage() {
  return (
    <Seite schluss={false}>
      <SeitenLd pfad="/impressum" name="Impressum" />
      <Kopf h1="Impressum" satz="Angaben gemäß § 5 DDG.">
        <Visitenkarte name={PROVIDER.name} marke={PROVIDER.brand} strasse={PROVIDER.street} ort={PROVIDER.zipCity} angaben={[
          { was: "Anbieter", wert: `${PROVIDER.name} (${PROVIDER.brand}), ${PROVIDER.street}, ${PROVIDER.zipCity}`, zeilen: [`${PROVIDER.name} (${PROVIDER.brand})`, PROVIDER.street, PROVIDER.zipCity] },
          { was: "E-Mail", wert: PROVIDER.email, href: `mailto:${PROVIDER.email}` },
          { was: "Telefon", wert: PROVIDER.phone, href: `tel:+49${PROVIDER.phone.replace(/\D/g, "").slice(1)}` },
          { was: "Verantwortlich für den Inhalt gemäß § 18 Abs. 2 MStV", wert: `${PROVIDER.name}, ${PROVIDER.street}, ${PROVIDER.zipCity}`, zeilen: [PROVIDER.name, "Anschrift wie oben"] },
        ]} />
      </Kopf>
      <section className={s.text}>
        <Mehr links={[["/kontakt", "Kontakt"], ["/datenschutz", "Datenschutz"], ["/agb", "AGB"]]} />
      </section>
    </Seite>
  );
}
