import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import Ausweise from "@/components/neu/Ausweise";
import { Kopf, Seite, Tasten, Teil, seite as s } from "@/components/neu/Seite";
import Heimat, { type Halt } from "@/components/neu/Heimat";
import h from "@/components/neu/heimat.module.css";

/**
 * Unternehmen (Stefan, 17.12.2026): wer Stundello baut, wie wir arbeiten, woher wir kommen.
 * Aufbau wie die Unternehmensseite von Forma SI (Grundsätze, Weg, Überblick, Ablauf, Team), nur für Stundello.
 * Bilder aus demselben Bestand (public/images). Texte deutsch; nur belegte Angaben
 * (Kontaktseite, Impressum, Forma SI). Keine erfundenen Zahlen.
 */
export const metadata: Metadata = {
  title: `Unternehmen — ${BRAND.name}`,
  description: "Wer hinter Stundello steht: ein festes Team aus Bayern, das Software für Schichtplanung in der Gebäudereinigung entwickelt und selbst betreut. Daten in Deutschland.",
  alternates: { canonical: "/unternehmen" },
  openGraph: {
    type: "website",
    url: "/unternehmen",
    siteName: BRAND.name,
    title: `Unternehmen — ${BRAND.name}`,
    description: "Wer hinter Stundello steht: ein inhabergeführtes Team aus Bayern, das Schichtplanung für Reinigungsfirmen entwickelt und betreut.",
    images: [{ url: "/og-stundello.png?v=6", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "AboutPage",
  "@id": `${SITE_URL}/unternehmen`,
  name: `Unternehmen — ${BRAND.name}`,
  url: `${SITE_URL}/unternehmen`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#organization` },
};

const WEG: [jahr: string, h: string, p: string][] = [
  ["2026", "Gründen", "Forma SI wird am 1. Oktober 2026 in Bayern gegründet."],
  ["2027", "Entdecken", "Die ersten Websites und Software-Projekte für Betriebe."],
  ["Heute", "Stundello", "Schichtplanung, Zeiten und Kontrolle für Reinigungsfirmen, im Browser und bald als App für iPhone und Android."],
];
const FAKTEN: [string, string][] = [["Produkt", "Stundello"], ["Anbieter", "Forma SI"], ["Gründer", "Stefan Dirnberger"], ["Erfahrung", "seit 2027 in Web und Software"], ["Sitz", "Bayern"], ["Hosting", "Frankfurt, Deutschland"], ["Für wen", "Reinigungsfirmen und Betriebe mit wechselnden Einsatzorten"]];
const HALTE: Halt[] = [
  { art: "bayern", wort: "Bayern", dazu: "Sitz und Team" },
  { art: "dach", wort: "DACH-Raum", dazu: "Deutschland, Österreich und die Schweiz sind unser Einzugsgebiet" },
  { art: "frankfurt", wort: "Frankfurt", dazu: "Hier liegen deine Daten" },
  { art: "zahl", wort: "2027", dazu: "Seitdem bauen wir Websites und Software" },
  { art: "marke", wort: "Stundello", dazu: "Inhabergeführt, Entwicklung und Betreuung aus einer Hand" },
];
const LEUTE = [
  { vor: "Stefan", nach: "Dirnberger", rolle: "Gründer und Inhaber,", dazu: "Konzeption und Produkt\u00adentwicklung", bild: "/images/gesicht-stefan.webp" },
  { vor: "Ramon", nach: "Dehner", rolle: "Leitung Kundenbetreuung", dazu: "und technischer Support", bild: "/images/gesicht-ramon.webp" },
];

export default function UnternehmenPage() {
  return (
    <Seite krume={["/unternehmen", "Unternehmen"]} ld={jsonLd}>
      <Kopf h1="Das Unternehmen hinter Stundello." grau="Aus Bayern." satz="Stundello ist die Software für Schichtplanung, Zeiterfassung und Kontrolle in der Gebäudereinigung. Entwickelt und betreut von einem festen Team in Bayern, mit einem persönlichen Ansprechpartner für deinen Betrieb." tasten={[["/kontakt", "Mit uns sprechen"], ["#team", "Das Team"]]}>
        <Heimat halte={HALTE} />
      </Kopf>
      <Teil id="team" grau>
        <div className={s.team}>
          <div>
            <h2>Hallo, wir sind Stundello.</h2>
            <p>Wir kommen aus der Auftragsarbeit für Betriebe und haben gesehen, wie viel Zeit Reinigungsfirmen mit Zetteln, Listen und Rückfragen verlieren. Daraus ist Stundello entstanden.</p>
            <p>Heute ist Stundello ein Produkt von Forma SI. Entwicklung und Betreuung verantworten Stefan Dirnberger und Ramon Dehner persönlich. Wer schreibt, landet direkt bei uns.</p>
            <Tasten liste={[["/kontakt", "Direkt schreiben"]]} />
          </div>
          <Ausweise leute={LEUTE} />
        </div>
      </Teil>
      <Teil h="Unsere Reise bisher." hell="Vom ersten Kundenprojekt bis zur eigenen Software."><ol className={h.reise}>{WEG.map(([j, k, p]) => <li key={j}><div><h3>{k}</h3><p>{p}</p></div><b>{j}</b></li>)}</ol></Teil>
      <Teil h="Das Unternehmen" hell="im Überblick." grau><dl className={h.fakten}>{FAKTEN.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></Teil>
    </Seite>
  );
}
