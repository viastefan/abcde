import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { einstieg } from "@/lib/tarif";
import { Fragen, Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import Duell from "@/components/neu/Duell";
import { Szene, type Stein } from "@/components/neu/Motive";
import Schieber from "@/components/neu/Schieber";
import { faqLd } from "@/components/site/SeitenTeile";

/**
 * Vergleich (Stefan, 22.12.2026): warum Stundello für die Leitung besser ist als Zettel, Tabelle, Chatgruppe
 * und eine reine Zeiterfassung. Keine Aussagen über einzelne Anbieter oder Marken, nur über Arbeitsweisen (§ 6 UWG).
 * Alle Stundello-Aussagen stehen so auch auf /sicherheit, /datenschutz und der Startseite.
 */
const TITEL = `Vergleich: besser als Zettel, Tabelle und Chatgruppe — ${BRAND.name}`;
const BESCHR = "Warum Reinigungsfirmen mit Stundello besser planen als mit Stundenzetteln, Tabellen und Chatgruppen: Zeiten vom Objekt, sicheres Protokoll, Lohn-Export.";

export const metadata: Metadata = {
  title: TITEL,
  description: BESCHR,
  alternates: { canonical: "/vergleich" },
  openGraph: { type: "website", url: "/vergleich", locale: "de_DE", siteName: BRAND.name, title: TITEL, description: BESCHR, images: [{ url: "/og-stundello.png?v=7", width: 1200, height: 630, alt: BRAND.name }] },
};

const ZEILEN: [string, string, string][] = [
  ["Arbeitszeit", "Wird abends aus dem Kopf nachgetragen.", "Startet am Objekt, mit Standort bei Start und Ende."],
  ["Nachweis", "Ein Stundenzettel lässt sich nachträglich ändern.", "Start, Ende und Freigabe hängen in einer Prüfkette. Jede spätere Korrektur bleibt sichtbar."],
  ["Dienstplan", "Liegt in einer Tabelle. Änderungen laufen über Anrufe und Chatgruppen.", "Ab Plus: ein Satz an Nello, du gibst frei. Das Team sieht den Plan in der App."],
  ["Ausfall", "Du telefonierst die Liste ab.", "Ab Plus: Nello schlägt Ersatz vor und wartet auf dein Ja."],
  ["Monatsende", "Du suchst Stundenzettel zusammen und tippst sie ab.", "Stundenzettel und Lohn-Export sind vorbereitet, als PDF oder CSV."],
  ["Kontrolle", "Fotos und Mängel liegen im privaten Chat.", "Kontrollen, Fotos und Berichte stehen beim Objekt."],
  ["Daten", "Verteilt auf Handys, Ordner und Postfächer.", "In einer App, mit Zugriff nach Rollen und Download jederzeit."],
];

/** Szene zu jeder Zeile, in derselben Reihenfolge. */
const SZENEN: Stein["m"][] = ["schicht", "historie", "plan", "vertretung", "zettel", "rundgang", "dateien"];

const FRAGEN: [string, string][] = [
  ["Was macht Stundello besser als Stundenzettel auf Papier?", "Die Zeit startet am Objekt, mit Standort bei Start und Ende. Start, Ende und Freigabe hängen in einer Prüfkette, jede spätere Korrektur bleibt sichtbar. Am Monatsende sind Stundenzettel und Lohn-Export vorbereitet."],
  ["Reicht nicht eine Tabelle für den Dienstplan?", "Ab Plus sagst du Nello in einem Satz, was sich ändert, gibst frei, und das Team sieht den Plan in der App."],
  ["Was unterscheidet Stundello von einer reinen Zeiterfassung?", "Stundello verbindet Zeiterfassung mit Dienstplan, Aufgaben, Rundgängen, Chat und Lohn-Export."],
  ["Kann ich meine Daten aus der alten App mitnehmen?", "Ja. Team, Objekte und Pläne liest du aus Screenshots oder einem Export ein."],
  ["Was kostet der Einstieg?", `Nichts. Free ist kostenlos und läuft nicht ab. Plus gibt es ab ${einstieg("team")} € netto im Monat.`],
];

const jsonLd = [
  { "@context": "https://schema.org", "@type": "WebPage", "@id": `${SITE_URL}/vergleich`, name: TITEL, description: BESCHR, url: `${SITE_URL}/vergleich`, inLanguage: "de", isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` } },
  faqLd(FRAGEN),
];

export default function VergleichPage() {
  return (
    <Seite krume={["/vergleich", "Vergleich"]} ld={jsonLd}>
      <Kopf h1="Besser als Zettel," grau="Tabelle und Chatgruppe." satz="Für die Leitung im Reinigungsbetrieb: was im Alltag bisher hakt und wie Stundello es löst." tasten={[["/register?von=vergleich", "Kostenlos starten"], ["/wechsel", "Wechsel zu Stundello"]]}><Schieber /></Kopf>
      <Teil h="Sieben Punkte," hell="Punkt für Punkt." grau>
        <Duell alt="Bisher" neu="Mit Stundello" runden={ZEILEN.map(([h, alt, neu], i) => ({ h, alt, neu, szene: <Szene m={SZENEN[i]} lang="de" /> }))} />
        <Mehr links={[["/sicherheit", "Sicherheit und Garantie"], ["/daten", "Wo deine Daten liegen"], ["/preise", "Preise"]]} />
      </Teil>
      <Fragen h="Häufige Fragen zum Vergleich." fragen={FRAGEN} />
    </Seite>
  );
}
