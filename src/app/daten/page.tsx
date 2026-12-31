import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Fragen, Karten, Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Datenweg from "@/components/neu/Datenweg";
import { faqLd } from "@/components/site/SeitenTeile";

/**
 * Wo deine Daten liegen (Stefan, 22.12.2026): offene Übersicht über Speicherort, Dienstleister, KI und Downloads.
 * Jede Angabe stammt aus der Datenschutzerklärung (/datenschutz) oder aus dem, was die App tatsächlich kann
 * (PDF-Wege unter /api/export/pdf, /api/wages/pdf, /api/admin/payroll/export, /api/admin/tax-export).
 * Nichts ergänzen, was dort nicht steht.
 */
const TITEL = `Wo deine Daten liegen — ${BRAND.name}`;
const BESCHR = "Stundello legt offen, wo Daten liegen, wer sie verarbeitet, was die KI erhält und wie du Stundenzettel und Lohnzettel als PDF herunterlädst.";

export const metadata: Metadata = {
  title: TITEL,
  description: BESCHR,
  alternates: { canonical: "/daten" },
  openGraph: { type: "website", url: "/daten", locale: "de_DE", siteName: BRAND.name, title: TITEL, description: BESCHR, images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }] },
};

const DIENSTE: [string, string, string][] = [
  ["Supabase", "Datenbank", "Konten, Zeiten, Pläne und Nachrichten liegen in Frankfurt am Main. Sitz in Singapur und den USA."],
  ["Vercel", "Hosting und Dateien", "Fotos und Dokumente liegen in Frankfurt am Main. Vercel leitet Anfragen an das Sprachmodell weiter und zählt mit deiner Zustimmung anonym die Website-Nutzung."],
  ["Anthropic", "Sprachmodell für Nello", "Nur mit deiner Erlaubnis. Sitz in den USA."],
  ["ElevenLabs", "Nellos Stimme", "Nur beim Vorlesen und nur, wenn Nellos eigene Stimme eingerichtet ist. Übertragen wird der vorgelesene Text. Sitz in den USA."],
  ["Resend", "E-Mail-Versand", "Anmelde-Codes, Einladungen, Berichte, deine Anfragen an uns und, mit Einwilligung, der Newsletter."],
  ["IONOS", "Unser E-Mail-Postfach", "Schreibst du uns eine Mail, liegt sie dort. Sitz in Deutschland."],
  ["Stripe", "Bezahlung der Tarife", "Kartendaten gehen direkt an Stripe. Stundello sieht sie nicht."],
  ["Google", "Karten, Ortssuche, Anmeldung", "Beim Laden einer Karte erfährt Google deine IP-Adresse. Anmeldung nur, wenn du „Mit Google“ wählst."],
  ["OpenStreetMap und Photon", "Kartenbilder und Adress-Suche", "Für Karten ohne Google."],
  ["Apple und Browser-Anbieter", "Push, Anmeldung, Spracheingabe", "Push nur, wenn du ihn einschaltest: gespeichert wird eine Kennung deines Geräts. Anmeldung nur, wenn du „Mit Apple“ wählst. Am iPhone wandelt Apple gesprochene Worte in Text um."],
];

const PDFS: [string, string][] = [
  ["Stundenzettel", "Für jeden Zeitraum, im eigenen Konto."],
  ["Lohnzettel", "Je Monat. Die Leitung lädt alle Lohnzettel eines Monats in einem PDF."],
  ["Arbeitsvertrag", "Der eigene Vertrag, für die Leitung auch die Verträge im Team."],
  ["Lohn-Export", "Je Monat als PDF oder CSV fürs Lohnbüro, nur aus freigegebenen Zeiten."],
  ["Steuer-Export", "Lohnkosten, Ausgaben und Rechnungen für den Steuerberater, mit Prüf-ID."],
  ["Protokoll und Historie", "Alle eigenen Schichten und das Arbeitsprotokoll."],
];

const FRAGEN: [string, string][] = [
  ["Wo speichert Stundello meine Daten?", "Daten und Dateien liegen in Frankfurt am Main: die Daten bei Supabase, Fotos und Dokumente bei Vercel. Supabase sitzt in Singapur und den USA, Vercel in den USA. Beide können von dort zugreifen. Auch andere Dienstleister sitzen in den USA oder können von dort zugreifen. Grundlage dafür sind der Datenschutzrahmen EU-USA oder die Standardvertragsklauseln der EU."],
  ["Welche Daten bekommt die KI?", "Nello fragt, bevor ein Sprachmodell genutzt wird. Erlaubst du es, gehen deine Frage, deine Anhänge und die nötigen Firmendaten über Vercel an Anthropic in den USA. Ohne Erlaubnis antwortet Nello nach festen Regeln auf dem Stundello-Server."],
  ["Kann ich Stundenzettel und Lohnzettel als PDF herunterladen?", "Ja. Stundenzettel, Lohnzettel, Arbeitsvertrag, Lohn-Export, Steuer-Export und Protokolle gibt es als PDF. Jede Person lädt ihre eigenen Unterlagen, die Leitung die ihrer Firma."],
  ["Wie lösche ich meine Daten?", "In den Einstellungen unter Datenschutz siehst du, was gespeichert ist, lädst deine Daten herunter und löschst dein Konto. Arbeitszeiten für eine Firma bleiben bei der Firma, solange das Gesetz es verlangt. In unserer verschlüsselten Sicherung bleibt Gelöschtes noch etwa 30 Tage."],
  ["Nutzt Stundello meine Daten für Werbung?", "Nein. Stundello nutzt deine Daten nicht für Werbung und verkauft sie nicht. Werbe-Tracker gibt es nicht."],
  ["Wer kann im Betrieb was sehen?", "Die Leitung sieht die Daten ihrer Firma. Mitarbeiter sehen ihre eigenen Zeiten und Aufgaben, den Plan und den Team-Chat. Auftraggeber sehen nur ihre Objekte mit Kontrollen und Berichten."],
];

const jsonLd = [
  { "@context": "https://schema.org", "@type": "WebPage", "@id": `${SITE_URL}/daten`, name: TITEL, description: BESCHR, url: `${SITE_URL}/daten`, inLanguage: "de", isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` } },
  faqLd(FRAGEN),
];

export default function DatenPage() {
  return (
    <Seite ld={jsonLd}>
      <Kopf h1="Wo deine Daten liegen." grau="Offen gelegt." satz="Speicherort, Dienstleister, was die KI erhält und wie du alles als PDF herunterlädst." tasten={[["/register?von=daten", "Kostenlos starten"], ["/datenschutz", "Datenschutz im Wortlaut"]]}><Datenweg /></Kopf>
      <Teil h="Wer Daten" hell="für uns verarbeitet." p="Jeder Dienstleister hat eine klare Aufgabe. Einige sitzen in den USA oder können von dort zugreifen. Grundlage sind der Datenschutzrahmen EU-USA oder die Standardvertragsklauseln der EU." grau>
        <div className={s.tabelle} role="table" aria-label="Dienstleister">
          <div role="row"><span role="columnheader">Anbieter</span><span role="columnheader">Aufgabe</span><span role="columnheader">Was das heißt</span></div>
          {DIENSTE.map(([a, b, c]) => <div key={a} role="row"><b role="cell">{a}</b><strong role="cell">{b}</strong><span role="cell">{c}</span></div>)}
        </div>
      </Teil>
      <Teil h="Alles als PDF." hell="Jederzeit." p="Deine Unterlagen gehören dir. Jede Person lädt ihre eigenen, die Leitung die ihrer Firma."><Karten karten={PDFS.map(([h, p], i) => ({ z: ["uhr", "geld", "vertrag", "rechnung", "formular", "dokumente"][i], h, p }))} /></Teil>
      <Teil h="Deine Rechte," hell="direkt in der App." grau>
        <Karten karten={[
          { z: "kontrolle", h: "Einsehen", p: "In den Einstellungen unter Datenschutz siehst du, was über dich gespeichert ist." },
          { z: "dokumente", h: "Herunterladen", p: "Du lädst deine Daten als Datei herunter, ohne Anfrage und ohne Wartezeit." },
          { z: "freigabe", h: "Löschen", p: "Du löschst dein Konto selbst. Konto, Profilbild, Hinweise und Push-Kennungen sind sofort weg." },
        ]} />
        <p className={s.fussnote}>Arbeitszeiten für eine Firma bleiben bei der Firma, solange das Gesetz es verlangt: nach dem Mindestlohngesetz zwei Jahre, für Steuer und Lohn länger.</p>
        <Mehr links={[["/sicherheit", "So bleibt das Protokoll fälschungssicher"], ["/konto-loeschen", "Konto löschen"], ["/datenschutz", "Datenschutzerklärung"]]} />
      </Teil>
      <Fragen h="Häufige Fragen zu deinen Daten." fragen={FRAGEN} />
    </Seite>
  );
}
