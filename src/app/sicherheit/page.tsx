import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Kette from "@/components/neu/Kette";
import Mosaik, { type Stein } from "@/components/neu/Motive";
import { DatenKlein, Urkunde } from "@/components/neu/Sicher";

export const metadata: Metadata = {
  title: `Sicherheit & Prüfsicherheit — ${BRAND.name}`,
  description:
    "Das Stundello-Arbeitsprotokoll ist fälschungssicher: Prüfkette, Prüf-ID auf jedem Export, Änderungen für immer sichtbar. Dazu Zugriff nach Rollen.",
  alternates: { canonical: "/sicherheit" },
  openGraph: {
    type: "website",
    url: "/sicherheit",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Sicherheit & Prüfsicherheit — ${BRAND.name}`,
    description:
      "Jede nachträgliche Änderung bleibt für immer sichtbar. So schützt Stundello deinen Nachweis.",
    images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const chain = [
  {
    nr: "1",
    title: "Jeder Eintrag zählt",
    text: "Start, Pause, Foto, Bericht — jeder Eintrag im Protokoll bekommt eine eigene Prüfsumme.",
  },
  {
    nr: "2",
    title: "Die Kette schließt sich",
    text: "Jede Prüfsumme enthält die des vorherigen Eintrags. Wer einen Eintrag verändert, bricht alle folgenden.",
  },
  {
    nr: "3",
    title: "Der Bruch wird sichtbar",
    text: "Die Prüfung läuft in der App: „Kette geprüft — lückenlos“ oder exakt die Stelle, an der sie reißt.",
  },
];

/** Szene und Breite zu den Schutzmaßnahmen, in der Reihenfolge von `points`. */
const SZENEN: Pick<Stein, "m" | "b" | "quer">[] = [{ m: "pruefid", b: 3 }, { m: "historie", b: 3 }, { m: "standort", b: 2 }, { m: "sperre", b: 2 }, { m: "dateien", b: 2 }, { m: "rollen", b: 6, quer: true }];

const points = [
  {
    title: "Prüf-ID auf jedem Export",
    text: "Jeder Lohn- und Steuer-Export trägt seine Prüf-ID und steht selbst im Protokoll — so lässt er sich jederzeit zuordnen.",
  },
  {
    title: "Änderungs-Historie offen",
    text: "Wer was wann geändert hat, steht im Protokoll — für Admins einsehbar, nicht löschbar.",
  },
  {
    title: "Standort nur bei Start und Ende",
    text: "Der Ort wird beim Anfangen und Beenden erfasst, als Nachweis. Live-Standort gibt es nur, wenn eine Kraft ihn für ihre Schicht selbst freigibt — und nur, solange ihre Schicht läuft.",
  },
  {
    title: "Freigaben sind gesperrt",
    text: "Freigegebene Zeiten lassen sich nicht still ändern. Eine Korrektur ist ein eigener Vorgang mit Grund — der alte Stand bleibt sichtbar.",
  },
  {
    title: "Deine Daten gehören dir",
    text: "In den Einstellungen siehst du, was gespeichert ist, lädst alles als Datei herunter oder löschst dein Konto.",
  },
  {
    title: "Zugriff nach Rollen",
    text: "Admins sehen ihre Firma, Kräfte ihre Schichten, Auftraggeber nur ihre Objekte — mehr nicht.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/sicherheit`,
  name: `Sicherheit & Prüfsicherheit — ${BRAND.name}`,
  url: `${SITE_URL}/sicherheit`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

/** Sicherheit im neuen Stil (Stefan, 31.12.2026): die Prüfkette zum Ausprobieren, die Garantie als Urkunde, die Schutzmaßnahmen als Mosaik, klein dazu, wo die Daten liegen (die ganze Liste steht auf /daten). */
export default function SicherheitPage() {
  return (
    <Seite ld={jsonLd}>
      <Kopf h1="Nachweis, der hält." grau="Auch später noch." satz="Ein Stundenzettel lässt sich nachträglich ändern, das Stundello-Protokoll nicht unbemerkt. Jeder Eintrag ist in eine Prüfkette eingehängt, die jede Veränderung verrät." tasten={[["/register?von=sicherheit", "Kostenlos starten"], ["#daten", "Wo deine Daten liegen"]]}>
        <Kette />
        <div className={s.spalten}>{chain.map((x) => <p key={x.nr}><b>{x.title}</b>{x.text}</p>)}</div>
      </Kopf>
      <Teil h="Unsere Garantie." hell="Jede nachträgliche Änderung bleibt für immer sichtbar." p="Das Schild „Fälschungssicher protokolliert“ steht im Protokoll deiner App und auf jedem Bericht, den deine Kunden bekommen. Vier kurze Klauseln, und nur das, was die Technik wirklich leistet." grau><Urkunde /></Teil>
      <Teil h="Geschützt," hell="wo es im Alltag zählt."><Mosaik steine={points.map((x, i) => ({ ...SZENEN[i], h: x.title, p: x.text }))} /></Teil>
      <Teil h="Wo deine Daten liegen." grau><DatenKlein /><Mehr links={[["/datenschutz", "Datenschutz im Detail"], ["/garantie", "Wunsch-Garantie"], ["/funktionen", "Alle Funktionen"]]} /></Teil>
    </Seite>
  );
}
