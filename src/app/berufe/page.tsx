import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import Rad, { type Beruf } from "@/components/neu/Rad";
import h from "@/components/neu/haus.module.css";

export const metadata: Metadata = {
  title: `Berufe — ${BRAND.name}`,
  description:
    "Stundello ist für Teams gemacht, die an wechselnden Orten arbeiten, mit Schwerpunkt Reinigung: Putzpläne je Objekt, Rundgänge mit Foto, Zeiten ohne Zettel.",
  alternates: { canonical: "/berufe" },
  openGraph: {
    type: "website",
    url: "/berufe",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Berufe — ${BRAND.name}`,
    description: "Für jeden Beruf gemacht — Schwerpunkt Reinigung.",
    images: [{ url: "/og-stundello.png?v=7", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const BERUFE: Beruf[] = [
  { k: "reinigung", h: "Reinigung", p: "Objekte, Bereiche und Rundgänge mit Foto. Hier ist Stundello am tiefsten ausgebaut.",
    ort: "Praxis Dr. Sommer", zeit: "06:00 bis 10:00", wer: ["Lena", "Marco"], schritte: ["Empfang", "Behandlungsraum", "Bad und WC"] },
  { k: "handwerk", h: "Handwerk", p: "Baustellen und Kundentermine planen, Zeiten je Einsatzort festhalten.",
    ort: "Umbau Bergstraße 4", zeit: "07:30 bis 16:00", wer: ["Jonas"], schritte: ["Leitungen verlegt", "Dosen gesetzt", "Foto fürs Protokoll"] },
  { k: "pflege", h: "Pflege", p: "Schichten und Einsätze im Blick, Zeiten ohne Zettel.",
    ort: "Wohngruppe Nord", zeit: "06:15 bis 13:30", wer: ["Petra", "Anna"], schritte: ["Frühstück", "Spaziergang", "Übergabe notiert"] },
  { k: "bau", h: "Bau", p: "Kolonnen einteilen, Start und Ende am Einsatzort.",
    ort: "Baustelle Südring", zeit: "07:00 bis 16:30", wer: ["Marco", "Amir", "Jonas"], schritte: ["Kolonne vollzählig", "Schalung geprüft", "Beton geliefert"] },
  { k: "garten", h: "Gartenbau", p: "Garten und Landschaft: wechselnde Objekte, feste Teams, klare Wochenpläne.",
    ort: "Stadtpark West", zeit: "08:00 bis 15:00", wer: ["Amir", "Kerstin"], schritte: ["Hecken geschnitten", "Rasen gemäht", "Beete gegossen"] },
  { k: "gastronomie", h: "Gastronomie", p: "Schichten planen, Pausen getrennt erfasst.",
    ort: "Café am Markt", zeit: "10:00 bis 18:30", wer: ["Anna", "Lena"], schritte: ["Küche vorbereitet", "Pause 30 Minuten", "Kasse gezählt"] },
  { k: "hausmeister", h: "Hausmeister", p: "Rundgänge je Objekt, Aufgaben mit Foto abhaken.",
    ort: "Lindenhof 8 bis 12", zeit: "07:00 bis 12:00", wer: ["Marco"], schritte: ["Heizung geprüft", "Licht im Treppenhaus", "Tonnen draußen"] },
  { k: "sicherheit", h: "Sicherheit", p: "Wer steht wann wo: Einsatzorte und Zeiten im Protokoll.",
    ort: "Messehalle Ost", zeit: "18:00 bis 02:00", wer: ["Jonas", "Kerstin"], schritte: ["Eingang besetzt", "Rundgang mit Foto", "Übergabe notiert"] },
  { k: "lieferdienste", h: "Lieferdienste", p: "Schicht starten am Handy, Stundenzettel am Monatsende.",
    ort: "Lager Innenstadt", zeit: "09:00 bis 14:00", wer: ["Amir"], schritte: ["Wagen beladen", "Ware ausgeliefert", "Rückgabe gebucht"] },
  { k: "buero", h: "Praxis", p: "Für Praxen und Büros: Dienstplan und Abwesenheiten für kleine Teams.",
    ort: "Praxis am Markt", zeit: "07:45 bis 17:00", wer: ["Petra", "Kerstin", "Lena"], schritte: ["Empfang besetzt", "Labor besetzt", "Vertretung steht"] },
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
  { k: "reinigung", h: "Reinigung", p: "Objekte, Bereiche, Rundgänge mit Foto: dein Team weiß ohne Rückfrage, was wo zu tun ist.", foto: "/photos/gross/kueche-reinigung-1.webp", lage: "50% 40%" },
  { k: "praxis", h: "Praxis und Büro", p: "Jeder Bereich mit eigener Liste, jede Aufgabe kurz erklärt. Auch für Vertretungen klar.", foto: "/photos/gross/praxis-raum-1.webp", lage: "50% 50%" },
  { k: "handwerk", h: "Handwerk", p: "Schicht am Einsatzort starten, Fahrten und Pausen sauber getrennt. Der Stundenzettel entsteht von selbst.", foto: "/photos/gross/handwerk-elektro.webp", lage: "50% 32%" },
  { k: "bau", h: "Bau", p: "Wer ist heute wo im Einsatz? Alles auf einen Blick, Abwesenheiten und Vertretungen inklusive.", foto: "/photos/gross/bau-team.webp", lage: "50% 70%" },
];

export default function BerufePage() {
  return (
    <Seite krume={["/berufe", "Berufe"]} ld={jsonLd}>
      <Kopf h1="Für jeden Beruf gemacht." grau="Schwerpunkt Reinigung." satz="Überall, wo Teams an wechselnden Orten arbeiten. Am tiefsten ausgebaut ist Stundello für Reinigungsbetriebe." tasten={[["/register?von=berufe", "Kostenlos starten"], ["/reinigung", "Stundello für Reinigung"]]}>
        <Rad berufe={BERUFE} name="Berufe" />
      </Kopf>
      <Teil h="Vier Bereiche aus der Nähe." hell="Eine App." grau>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className={h.wand}>{BEREICHE.map((b) => <article key={b.k}><img src={b.foto} style={{ objectPosition: b.lage }} width={1600} height={1067} alt="" loading="lazy" draggable={false} /><div><h3>{b.h}</h3><p>{b.p}</p></div></article>)}</div>
        <Mehr links={[["/gebaeudereinigung", "Gebäudereinigung"], ["/funktionen", "Alle Funktionen"], ["/preise", "Preise"], ["/ablauf", "So funktioniert es"]]} />
      </Teil>
    </Seite>
  );
}
