import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Fragen, Karten, Kopf, Seite, Tasten, Teil, seite as s } from "@/components/neu/Seite";
import Film from "@/components/neu/Film";
import { Rechnung, Rundgang, Schicht } from "@/components/neu/Szenen";
import { faqLd } from "@/components/site/SeitenTeile";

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
    images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
  },
};

/** Die drei Ablauf-Schritte — bis 12.12.2026 Sektion der Startseite,
    mit dem 6-Abschnitte-Schnitt (Nr. 117) hierher gezogen. */
const steps = [
  {
    nr: "1",
    title: "Schicht starten",
    text: "Ein Klick am Einsatzort, und Zeit und Standort sind erfasst.",
  },
  {
    nr: "2",
    title: "Arbeiten",
    text: "Pausen, Momente und Aufgaben laufen in derselben Schicht mit.",
  },
  {
    nr: "3",
    title: "Fertig",
    text: "Dokumentiert und versandbereit. Aus den Stunden wird die Rechnung.",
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

const FRAGEN: [string, string][] = [
  ["Wie startet eine Schicht in Stundello?", "Mit einem Klick am Einsatzort. Zeit und Standort sind damit erfasst."],
  ["Was läuft während der Schicht mit?", "Pausen, Momente und Aufgaben laufen in derselben Schicht mit."],
  ["Was passiert am Ende der Schicht?", "Die Schicht ist dokumentiert und versandbereit. Aus den Stunden wird die Rechnung."],
  ["Brauche ich einen Demo-Termin?", "Nein. Stundello startet kostenlos im Browser, ohne Verkaufsgespräch und ohne Wartezeit."],
];

/** So funktioniert es (Stefan, 31.12.2026): drei Schritte als Film, danach der Einstieg und die Fragen. */
export default function AblaufPage() {
  return (
    <Seite ld={[jsonLd, faqLd(FRAGEN)]}>
      <Kopf h1="So funktioniert es." grau="Drei Schritte." satz="Vom ersten Klick am Einsatzort bis zur Rechnung aus den Stunden." tasten={[["/register?von=ablauf", "Kostenlos starten"], ["/demo-start", "Demo ansehen"]]}>
        <Film name="Der Ablauf" teile={steps.map((x, i) => ({ k: x.nr, h: x.title, p: x.text, bild: ["morgen", "licht", "tarif-plus"][i], szene: [<Schicht key="a" />, <Rundgang key="b" />, <Rechnung key="c" />][i] }))} />
      </Kopf>
      <Teil h="Loslegen statt Demo buchen." hell="Kein Verkaufsgespräch, keine Wartezeit: Stundello startet kostenlos im Browser." grau>
        <Karten karten={[
          { z: "home", h: "Firma anlegen", p: "Kostenlos, direkt im Browser, ohne Termin.", href: "/register?von=ablauf" },
          { z: "objekte", h: "Erstes Objekt eintragen", p: "Adresse und Bereiche genügen für den ersten Einsatz.", href: "/docs" },
          { z: "team", h: "Team einladen", p: "Per Link oder Code. Der erste Einsatz läuft noch am selben Tag.", href: "/docs" },
        ]} />
        <div className={s.mitte}><Tasten liste={[["/register", "Kostenlos starten"], ["/demo-start", "Demo ansehen"]]} /></div>
      </Teil>
      <Fragen h="Häufige Fragen zum Ablauf." fragen={FRAGEN} />
    </Seite>
  );
}
