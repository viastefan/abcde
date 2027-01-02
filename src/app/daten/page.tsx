import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Fragen, Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Datenweg from "@/components/neu/Datenweg";
import Mosaik from "@/components/neu/Motive";
import Dienste, { type Gruppe } from "@/components/neu/Dienste";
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
  openGraph: { type: "website", url: "/daten", locale: "de_DE", siteName: BRAND.name, title: TITEL, description: BESCHR, images: [{ url: "/og-stundello.png?v=7", width: 1200, height: 630, alt: BRAND.name }] },
};

const DIENSTE: Gruppe[] = [
  { h: "Speichern", p: "Deine Daten und Dateien liegen in Frankfurt am Main.", dienste: [
    { zeichen: "daten", name: "Supabase", aufgabe: "Datenbank", text: "Konten, Zeiten, Pläne und Nachrichten liegen in Frankfurt am Main.", sitz: "Singapur und USA" },
    { zeichen: "foto", name: "Vercel", aufgabe: "Hosting und Dateien", text: "Fotos und Dokumente liegen in Frankfurt am Main. Vercel leitet Anfragen an das Sprachmodell weiter und zählt mit deiner Zustimmung anonym die Website-Nutzung.", sitz: "USA" },
  ] },
  { h: "Nello", p: "Ein Sprachmodell arbeitet nur mit deiner Erlaubnis.", dienste: [
    { zeichen: "chat", name: "Anthropic", aufgabe: "Sprachmodell für Nello", text: "Nur mit deiner Erlaubnis. Dann gehen deine Frage, deine Anhänge und die nötigen Firmendaten dorthin.", sitz: "USA" },
    { zeichen: "stimme", name: "ElevenLabs", aufgabe: "Nellos Stimme", text: "Nur beim Vorlesen und nur, wenn Nellos eigene Stimme eingerichtet ist. Übertragen wird der vorgelesene Text.", sitz: "USA" },
  ] },
  { h: "E-Mail und Bezahlung", p: "Kartendaten gehen direkt an Stripe, Stundello sieht sie nicht.", dienste: [
    { zeichen: "brief", name: "Resend", aufgabe: "E-Mail-Versand", text: "Anmelde-Codes, Einladungen, Berichte, deine Anfragen an uns und, mit Einwilligung, der Newsletter.", sitz: "USA" },
    { zeichen: "postfach", name: "IONOS", aufgabe: "Unser E-Mail-Postfach", text: "Schreibst du uns eine Mail, liegt sie dort.", sitz: "Deutschland" },
    { zeichen: "bezahlkarte", name: "Stripe", aufgabe: "Bezahlung der Tarife", text: "Stripe bekommt Firmenname, E-Mail-Adresse, Tarif und Rechnungsanschrift. Kartendaten gehen direkt an Stripe.", sitz: "Irland und USA" },
  ] },
  { h: "Karten und Geräte", p: "Anmeldung und Mitteilungen nur, wenn du sie wählst.", dienste: [
    { zeichen: "standort", name: "Google", aufgabe: "Karten, Ortssuche, Anmeldung", text: "Beim Laden einer Karte erfährt Google deine IP-Adresse. Anmeldung nur, wenn du „Mit Google“ wählst.", sitz: "Irland und USA" },
    { zeichen: "karte", name: "OpenStreetMap und Photon", aufgabe: "Kartenbilder und Adress-Suche", text: "Kartenbilder, wenn Google nicht lädt. Photon bekommt jede Adresse, die die Leitung sucht, und ihren Standort, wenn sie ihn für ein Objekt nutzt." },
    { zeichen: "geraet", name: "Apple und Browser-Anbieter", aufgabe: "Push, Anmeldung, Spracheingabe", text: "Push nur, wenn du ihn einschaltest: gespeichert wird eine Kennung deines Geräts. Anmeldung nur, wenn du „Mit Apple“ wählst. Gesprochene Worte wandelt am iPhone Apple in Text um, im Browser dessen Anbieter, auf Android der Sprachdienst deines Geräts.", sitz: "Apple: Irland und USA" },
  ] },
];

const FRAGEN: [string, string][] = [
  ["Wo speichert Stundello meine Daten?", "Daten und Dateien liegen in Frankfurt am Main: die Daten bei Supabase, Fotos und Dokumente bei Vercel. Supabase sitzt in Singapur und den USA, Vercel in den USA. Beide können von dort zugreifen. Auch andere Dienstleister sitzen in den USA oder können von dort zugreifen. Grundlage dafür sind der Datenschutzrahmen EU-USA oder die Standardvertragsklauseln der EU."],
  ["Welche Daten bekommt die KI?", "Nello fragt, bevor ein Sprachmodell genutzt wird. Erlaubst du es, gehen deine Frage, deine Anhänge und die nötigen Firmendaten über Vercel an Anthropic in den USA. Ohne Erlaubnis antwortet Nello nach festen Regeln auf dem Stundello-Server."],
  ["Kann ich Stundenzettel und Lohnzettel als PDF herunterladen?", "Ja. Stundenzettel, Lohnzettel, Arbeitsvertrag, Lohn-Export, Steuer-Export und Protokolle gibt es als PDF. Jede Person lädt ihre eigenen Unterlagen, die Leitung die ihrer Firma."],
  ["Wie lösche ich meine Daten?", "Im Browser in den Einstellungen unter Datenschutz, in der App unter „Mehr“: Dort lädst du deine Daten herunter und löschst dein Konto. Arbeitest du für eine Firma, bleiben deine Arbeitszeiten bei ihr, solange das Gesetz es verlangt. In unserer verschlüsselten Sicherung bleibt Gelöschtes noch etwa 30 Tage."],
  ["Nutzt Stundello meine Daten für Werbung?", "Nein. Stundello nutzt deine Daten nicht für Werbung und verkauft sie nicht. Werbe-Tracker gibt es nicht."],
  ["Wer kann im Betrieb was sehen?", "Die Leitung sieht die Daten ihrer Firma. Mitarbeiter sehen ihre eigenen Zeiten und Aufgaben, den Plan und den Team-Chat. Auftraggeber sehen nur ihre Objekte mit Kontrollen und die Berichte, die man ihnen schickt. In einem Kunden-Bericht stehen Namen, Einsatzzeiten und der Standort bei Start und Ende."],
];

const jsonLd = [
  { "@context": "https://schema.org", "@type": "WebPage", "@id": `${SITE_URL}/daten`, name: TITEL, description: BESCHR, url: `${SITE_URL}/daten`, inLanguage: "de", isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` } },
  faqLd(FRAGEN),
];

export default function DatenPage() {
  return (
    <Seite krume={["/daten", "Wo deine Daten liegen"]} ld={jsonLd}>
      <Kopf h1="Wo deine Daten liegen." grau="Offen gelegt." satz="Speicherort, Dienstleister, was die KI erhält und wie du alles als PDF herunterlädst." tasten={[["/register?von=daten", "Kostenlos starten"], ["/datenschutz", "Datenschutz im Wortlaut"]]}><Datenweg /></Kopf>
      <Teil h="Wer Daten" hell="für uns verarbeitet." p="Jeder Dienstleister hat eine klare Aufgabe. Einige sitzen in den USA oder können von dort zugreifen. Grundlage sind der Datenschutzrahmen EU-USA oder die Standardvertragsklauseln der EU." grau>
        <Dienste gruppen={DIENSTE} />
      </Teil>
      <Teil h="Deine Rechte," hell="direkt in der App.">
        <Mosaik lang="de" steine={[
          { m: "akte", h: "Einsehen", p: "Im Browser siehst du unter Datenschutz, wie viele Schichten, Aufgaben und Hinweise zu dir gespeichert sind." },
          { m: "dateien", h: "Herunterladen", p: "Du lädst deine Daten als Datei herunter, ohne Anfrage und ohne Wartezeit." },
          { m: "loeschen", h: "Löschen", p: "Du löschst dein Konto selbst. Konto, Hinweise und Push-Kennungen sind sofort weg. Bei Inhabern dauert es bis zu 30 Tage." },
        ]} />
        <p className={s.fussnote}>Arbeitest du für eine Firma, bleiben deine Arbeitszeiten bei ihr, solange das Gesetz es verlangt: nach dem Mindestlohngesetz zwei Jahre, für Steuer und Lohn länger.</p>
        <Mehr links={[["/sicherheit", "So bleibt das Protokoll fälschungssicher"], ["/konto-loeschen", "Konto löschen"], ["/datenschutz", "Datenschutzerklärung"]]} />
      </Teil>
      <Fragen h="Häufige Fragen zu deinen Daten." fragen={FRAGEN} grau />
    </Seite>
  );
}
