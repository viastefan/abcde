import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Fragen, Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import Duell from "@/components/neu/Duell";
import Mosaik, { Szene, type Stein } from "@/components/neu/Motive";
import Schieber from "@/components/neu/Schieber";
import { faqLd } from "@/components/site/SeitenTeile";

/**
 * Vergleich (Stefan, 22.12.2026): warum Stundello für die Leitung besser ist als Zettel, Tabelle, Chatgruppe
 * und eine reine Zeiterfassung. Keine Aussagen über einzelne Anbieter, nur über Arbeitsweisen.
 * Alle Stundello-Aussagen stehen so auch auf /sicherheit, /datenschutz und der Startseite.
 */
const TITEL = `Vergleich: besser als Zettel, Excel und Chatgruppe — ${BRAND.name}`;
const BESCHR = "Warum Reinigungsfirmen mit Stundello besser planen als mit Stundenzetteln, Excel und Chatgruppen: Zeiten vom Objekt, sicheres Protokoll, Lohn-Export.";

export const metadata: Metadata = {
  title: TITEL,
  description: BESCHR,
  alternates: { canonical: "/vergleich" },
  openGraph: { type: "website", url: "/vergleich", locale: "de_DE", siteName: BRAND.name, title: TITEL, description: BESCHR, images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }] },
};

const ZEILEN: [string, string, string][] = [
  ["Arbeitszeit", "Wird abends aus dem Kopf nachgetragen.", "Startet am Objekt, mit Standort bei Start und Ende."],
  ["Nachweis", "Ein Stundenzettel lässt sich nachträglich ändern.", "Jeder Eintrag hängt in einer Prüfkette. Jede Änderung bleibt sichtbar."],
  ["Dienstplan", "Liegt in einer Tabelle. Änderungen laufen über Anrufe und Chatgruppen.", "Ein Satz an Nello, du gibst frei. Das Team sieht den Plan in der App."],
  ["Ausfall", "Du telefonierst die Liste ab.", "Nello schlägt Ersatz vor und wartet auf dein Ja."],
  ["Monatsende", "Du suchst Stundenzettel zusammen und tippst sie ab.", "Stundenzettel und Lohn-Export sind vorbereitet, als PDF oder CSV."],
  ["Kontrolle", "Fotos und Mängel liegen im privaten Chat.", "Rundgänge, Fotos und Berichte stehen beim Objekt."],
  ["Daten", "Verteilt auf Handys, Ordner und Postfächer.", "An einem Ort, mit Zugriff nach Rollen und Download jederzeit."],
];

const GRUENDE: Stein[] = [
  { m: "schicht", b: 3, h: "Zeiten, die stimmen", p: "Die Zeit startet am Objekt. Freigegebene Zeiten lassen sich nicht still ändern, eine Korrektur ist ein eigener Vorgang mit Grund." },
  { m: "plan", b: 3, h: "Planen in einem Satz", p: "Nello legt Schichten an, prüft Konflikte und wartet. Erst deine Freigabe macht einen Plan gültig." },
  { m: "zettel", h: "Lohn ohne Abtippen", p: "Der Lohn-Export entsteht aus freigegebenen Zeiten, mit Zuschlägen, als PDF oder CSV fürs Lohnbüro." },
  { m: "kunde", h: "Nachweis für Kunden", p: "Auftraggeber sehen nur ihre Objekte mit Kontrollen und Berichten." },
  { m: "handy", h: "Ein Team, eine App", p: "Plan, Aufgaben und Chat an einem Ort. Mitarbeiter sehen ihre eigenen Zeiten und Aufgaben." },
  { m: "dateien", b: 6, quer: true, h: "Daten offen gelegt", p: "Du siehst, wo Daten liegen und wer sie verarbeitet, und lädst alles herunter." },
];
/** Szene zu jeder Zeile, in derselben Reihenfolge. */
const SZENEN: Stein["m"][] = ["schicht", "historie", "plan", "vertretung", "zettel", "rundgang", "dateien"];

const FRAGEN: [string, string][] = [
  ["Was macht Stundello besser als Stundenzettel auf Papier?", "Die Zeit startet am Objekt, mit Standort bei Start und Ende. Jeder Eintrag hängt in einer Prüfkette, sodass jede nachträgliche Änderung sichtbar bleibt. Am Monatsende sind Stundenzettel und Lohn-Export vorbereitet."],
  ["Reicht nicht eine Excel-Tabelle für den Dienstplan?", "Eine Tabelle zeigt den Plan, verteilt ihn aber nicht. In Stundello sagst du Nello in einem Satz, was sich ändert, gibst frei, und das Team sieht den Plan in der App."],
  ["Was unterscheidet Stundello von einer reinen Zeiterfassung?", "Stundello verbindet Zeiterfassung mit Dienstplan, Aufgaben, Rundgängen, Chat und Lohn-Export. Nello plant mit, ändert aber nichts ohne deine Bestätigung."],
  ["Kann ich meine Daten aus der alten App mitnehmen?", "Ja. Team, Objekte und Pläne lassen sich aus der alten App oder aus Excel einlesen."],
  ["Was kostet der Einstieg?", "Der Einstieg ist kostenlos und ohne Demo-Termin möglich. Berechnet wird nur, wer im Einsatz arbeitet."],
];

const jsonLd = [
  { "@context": "https://schema.org", "@type": "WebPage", "@id": `${SITE_URL}/vergleich`, name: TITEL, description: BESCHR, url: `${SITE_URL}/vergleich`, inLanguage: "de", isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` } },
  faqLd(FRAGEN),
];

export default function VergleichPage() {
  return (
    <Seite ld={jsonLd}>
      <Kopf h1="Besser als Zettel," grau="Excel und Chatgruppe." satz="Für die Leitung im Reinigungsbetrieb: was im Alltag bisher hakt und wie Stundello es löst." tasten={[["/register?von=vergleich", "Kostenlos starten"], ["/wechsel", "Wechsel zu Stundello"]]}><Schieber /></Kopf>
      <Teil h="Sieben Punkte," hell="Punkt für Punkt." grau>
        <Duell alt="Bisher" neu="Mit Stundello" runden={ZEILEN.map(([h, alt, neu], i) => ({ h, alt, neu, szene: <Szene m={SZENEN[i]} /> }))} />
      </Teil>
      <Teil h="Sechs Gründe" hell="für die Leitung.">
        <Mosaik steine={GRUENDE} />
        <Mehr links={[["/sicherheit", "Sicherheit und Garantie"], ["/daten", "Wo deine Daten liegen"], ["/preise", "Preise"]]} />
      </Teil>
      <Fragen h="Häufige Fragen zum Vergleich." fragen={FRAGEN} grau />
    </Seite>
  );
}
