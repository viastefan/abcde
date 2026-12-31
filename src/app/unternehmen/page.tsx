import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import DachMap from "@/components/DachMap";
import { SITE_URL } from "@/lib/siteurl";
import Ausweise from "@/components/neu/Ausweise";
import { Buehne, Karten, Kopf, Seite, Tasten, Teil, seite as s } from "@/components/neu/Seite";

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
    images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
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

const GRUND = [
  { z: "team", h: "Persönliche Betreuung", p: "Entwicklung und Betreuung verantworten Stefan Dirnberger und Ramon Dehner persönlich. Anfragen landen nicht im Callcenter, sondern direkt bei den Verantwortlichen." },
  { z: "freigabe", h: "Nichts ohne dein Ja", p: "Nello schlägt vor, prüft Konflikte und wartet. Erst deine Freigabe macht einen Plan gültig." },
  { z: "schluessel", h: "Daten in Deutschland", p: "Gehostet in Frankfurt, verarbeitet nach DSGVO. Löschen geht jederzeit." },
  { z: "zauber", h: "Kostenlos anfangen", p: "Der Einstieg ist kostenlos und ohne Demo-Termin möglich. Berechnet wird nur, wer im Einsatz arbeitet." },
];
const WEG: [jahr: string, bild: string, h: string, p: string][] = [
  ["2018", "falte-1", "Entdecken", "Die ersten Websites und Software-Projekte für Betriebe."],
  ["2026", "rose", "Gründen", "Aus den Projekten wird Forma SI, gegründet am 1. Oktober 2026 in Bayern."],
  ["Heute", "orbit", "Stundello", "Schichtplanung, Zeiten und Kontrolle für Reinigungsfirmen, als Web-App und als App fürs Handy."],
];
const ABLAUF = [
  { z: "home", h: "Starten", p: "Konto anlegen und das erste Objekt eintragen." },
  { z: "wechsel", h: "Mitnehmen", p: "Team, Objekte und Pläne aus der alten App oder aus Excel einlesen lassen." },
  { z: "kalender", h: "Planen", p: "Ein Satz an Nello genügt. Der Plan steht, sobald du freigibst." },
  { z: "pokal", h: "Bleiben", p: "Wir entwickeln weiter. Updates sind in jedem Tarif enthalten." },
];
const FAKTEN: [string, string][] = [["Produkt", "Stundello"], ["Anbieter", "Forma SI"], ["Gründer", "Stefan Dirnberger"], ["Erfahrung", "seit 2018 in Web und Software"], ["Sitz", "Bayern"], ["Für wen", "Reinigungsfirmen und Betriebe mit wechselnden Einsatzorten"], ["Hosting", "Frankfurt, Deutschland"]];
const BAND: [string, string][] = [["Bayern", "Sitz und Team"], ["Seit 2018", "Web und Software"], ["Frankfurt am Main", "Daten in Deutschland"], ["Inhabergeführt", "Entwicklung und Betreuung"]];
const LEUTE = [
  { vor: "Stefan", nach: "Dirnberger", rolle: "Gründer und Inhaber,", dazu: "Konzeption und Produktentwicklung", bild: "/images/stefan-480w.webp", lage: "50% 18%" },
  { vor: "Ramon", nach: "Dehner", rolle: "Leitung Kundenbetreuung", dazu: "und technischer Support", bild: "/images/team-hardware-480w.webp", lage: "50% 20%" },
];

export default function UnternehmenPage() {
  return (
    <Seite ld={jsonLd}>
      <Kopf h1="Das Unternehmen hinter Stundello." grau="Aus Bayern." satz="Stundello ist die Software für Schichtplanung, Zeiterfassung und Kontrolle in der Gebäudereinigung. Entwickelt und betreut von einem festen Team in Bayern, mit einem persönlichen Ansprechpartner für deinen Betrieb." tasten={[["/kontakt", "Mit uns sprechen"], ["#team", "Das Team"]]}>
        <Buehne bild="perle"><div className={`site-scope ${s.dach}`}><DachMap /></div></Buehne>
        <div className={s.zahlen} data-paare>{BAND.map(([a, b]) => <p key={a}><b>{a}</b><span>{b}</span></p>)}</div>
      </Kopf>
      <Teil h="Wie wir arbeiten." hell="Vier Grundsätze." grau><Karten spalten={4} karten={GRUND} /></Teil>
      <Teil id="team">
        <div className={s.team}>
          <div>
            <h2>Hallo, wir sind Stundello.</h2>
            <p>Wir kommen aus der Auftragsarbeit für Betriebe und haben gesehen, wie viel Zeit Reinigungsfirmen mit Zetteln, Listen und Rückfragen verlieren. Daraus ist Stundello entstanden.</p>
            <p>Heute ist Stundello ein Produkt von Forma SI. Entwicklung und Betreuung verantworten Stefan Dirnberger und Ramon Dehner persönlich. Wer anruft oder schreibt, landet direkt bei uns.</p>
            <Tasten liste={[["/kontakt", "Direkt schreiben"]]} />
          </div>
          <Ausweise leute={LEUTE} />
        </div>
      </Teil>
      <Teil h="Unsere Reise bisher." hell="Vom ersten Kundenprojekt bis zur eigenen Software." grau><ol className={s.reise}>{WEG.map(([j, bild, h, p]) => <li key={j}><b style={{ "--bild": `url(/media/gemalt/${bild}.webp)` } as CSSProperties}>{j}</b><h3>{h}</h3><p>{p}</p></li>)}</ol></Teil>
      <Teil h="Das Unternehmen" hell="im Überblick."><div className={s.tabelle} data-zwei data-halb>{FAKTEN.map(([a, b]) => <div key={a}><b>{a}</b><span>{b}</span></div>)}</div></Teil>
      <Teil h="So läuft es ab." hell="Vom Start bis zum Alltag." grau><Karten spalten={4} karten={ABLAUF} /></Teil>
    </Seite>
  );
}
