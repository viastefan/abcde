import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Karten, Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import Film from "@/components/neu/Film";
import AufFoto from "@/components/neu/AufFoto";

export const metadata: Metadata = {
  title: `Berufe — ${BRAND.name}`,
  description:
    "Stundello ist für jeden Beruf gemacht, der draußen arbeitet — mit Schwerpunkt Reinigung: Putzpläne je Objekt, Rundgänge mit Foto-Bericht, Zeiten ohne Zettel.",
  alternates: { canonical: "/berufe" },
  openGraph: {
    type: "website",
    url: "/berufe",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Berufe — ${BRAND.name}`,
    description: "Für jeden Beruf gemacht — Schwerpunkt Reinigung.",
    images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const KARTEN = [
  { h: "Handwerk", p: "Baustellen und Kundentermine planen, Zeiten je Auftrag festhalten.", z: "geraet" },
  { h: "Pflege", p: "Touren und Schichten im Blick, Zeiten ohne Zettel.", z: "krank" },
  { h: "Bau", p: "Kolonnen einteilen, Start und Ende am Einsatzort.", z: "objekte" },
  { h: "Garten und Landschaft", p: "Wechselnde Objekte, feste Teams, klare Wochenpläne.", z: "standort" },
  { h: "Gastronomie", p: "Schichten planen, Pausen getrennt erfasst.", z: "kalender" },
  { h: "Hausmeister", p: "Rundgänge je Objekt, Aufgaben mit Foto abhaken.", z: "rundgang" },
  { h: "Sicherheit", p: "Wer steht wann wo: Einsatzorte und Zeiten im Protokoll.", z: "schloss" },
  { h: "Lieferdienste", p: "Touren starten mit einem Klick, Stundenzettel am Monatsende.", z: "wechsel" },
  { h: "Praxen und Büros", p: "Dienstplan und Abwesenheiten für kleine Teams.", z: "dokumente" },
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

/** Vier Bereiche als Film mit Fotos. Personen, Orte und Zeiten sind Beispiele. */
const BEREICHE = [
  { k: "reinigung", h: "Reinigung", p: "Objekte, Bereiche, Rundgänge mit Foto: dein Team weiß ohne Rückfrage, was wo zu tun ist.", foto: "/photos/gross/kueche-reinigung-1.webp", lage: "50% 40%", wer: ["p07", "Praxis Dr. Sommer", "Lena, 06:00 bis 10:00"] },
  { k: "praxis", h: "Praxis und Büro", p: "Jeder Bereich mit eigener Liste, jede Aufgabe kurz erklärt. Auch für Vertretungen klar.", foto: "/photos/gross/praxis-raum-1.webp", lage: "50% 50%", wer: ["p20", "Behandlungsraum 2", "Petra, 17:00 bis 18:30"] },
  { k: "handwerk", h: "Handwerk", p: "Schicht am Einsatzort starten, Fahrten und Pausen sauber getrennt. Der Stundenzettel entsteht von selbst.", foto: "/photos/gross/handwerk-elektro.webp", lage: "50% 32%", wer: ["p04", "Neubau Lindenstraße", "Marco, 07:00 bis 15:30"] },
  { k: "bau", h: "Bau", p: "Wer ist heute wo im Einsatz? Alles auf einen Blick, Abwesenheiten und Vertretungen inklusive.", foto: "/photos/gross/bau-team.webp", lage: "50% 70%", wer: ["p11", "Baustelle Hafen", "Kolonne 2, sechs Personen"] },
];

export default function BerufePage() {
  return (
    <Seite ld={jsonLd}>
      <Kopf h1="Für jeden Beruf gemacht." grau="Schwerpunkt Reinigung." satz="Überall, wo Teams an wechselnden Orten arbeiten. Am tiefsten ausgebaut ist Stundello für Reinigungsbetriebe." tasten={[["/register?von=berufe", "Kostenlos starten"], ["/reinigung", "Stundello für Reinigung"]]}>
        <Film hoch name="So sieht es in deiner Branche aus" teile={BEREICHE.map((b) => ({ ...b, szene: <AufFoto wer={b.wer} /> }))} />
      </Kopf>
      <Teil h="Weitere Berufe." hell="Gleiche App." grau>
        <Karten karten={KARTEN} />
        <Mehr links={[["/gebaeudereinigung", "Gebäudereinigung"], ["/funktionen", "Alle Funktionen"], ["/preise", "Preise"], ["/ablauf", "So funktioniert es"]]} />
      </Teil>
    </Seite>
  );
}
