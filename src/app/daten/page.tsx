import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { SbnFragen, SbnKopf, SbnMehr, SbnRahmen, faqLd } from "@/components/site/SeitenTeile";
import { SITE_URL } from "@/lib/siteurl";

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

const Datei = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M11.5 2.5H6A1.5 1.5 0 0 0 4.5 4v12A1.5 1.5 0 0 0 6 17.5h8a1.5 1.5 0 0 0 1.5-1.5V6.5l-4-4z" /><path d="M11.5 2.5v4h4M10 9.5v4.5M7.9 12l2.1 2.1 2.1-2.1" /></svg>
);

export default function DatenPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <div className="sbn">
          <SbnKopf h1={<>Wo deine Daten liegen.</>} text="Offen gelegt: Speicherort, Dienstleister, was die KI erhält und wie du alles als PDF herunterlädst.">
            <Link prefetch={false} href="/register?von=daten" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Kostenlos starten</Link>
            <Link prefetch={false} href="/datenschutz" className="sbn-link">Datenschutz im Wortlaut</Link>
          </SbnKopf>

          <SbnRahmen className="dtn-weg">
            <div className="dtn-fluss" aria-label="Weg der Daten">
              <div className="dtn-st"><small>Eingabe</small><b>App und Browser</b><span>Zeiten, Pläne, Fotos, Nachrichten</span></div>
              <i className="dtn-pf" aria-hidden />
              <div className="dtn-st is-kern"><small>Speicher</small><b>Frankfurt</b><span>Daten und Dateien</span></div>
              <i className="dtn-pf" aria-hidden />
              <div className="dtn-st"><small>Ausgabe</small><b>PDF und CSV</b><span>Stundenzettel, Lohn, Protokoll</span></div>
            </div>
            <div className="dtn-ki">
              <span className="dtn-schalter" aria-hidden><i /></span>
              <p><b>Sprachmodell nur mit Erlaubnis.</b> Nello fragt, bevor ein Sprachmodell genutzt wird. Erlaubst du es, gehen deine Frage, deine Anhänge und die nötigen Firmendaten über Vercel an Anthropic in den USA. Ohne Erlaubnis antwortet Nello nach festen Regeln auf unserem Server.</p>
            </div>
          </SbnRahmen>

          <section className="sbn-sek">
            <h2>Wer Daten für uns verarbeitet.</h2>
            <p className="sbn-lead">Jeder Dienstleister hat eine klare Aufgabe. Einige sitzen in den USA oder können von dort zugreifen. Grundlage sind der Datenschutzrahmen EU-USA oder die Standardvertragsklauseln der EU.</p>
            <div className="sbn-tab" role="table" aria-label="Dienstleister">
              <div className="sbn-tr sbn-th" role="row"><span role="columnheader">Anbieter</span><span role="columnheader">Aufgabe</span><span role="columnheader">Was das heißt</span></div>
              {DIENSTE.map(([a, b, c]) => (
                <div key={a} className="sbn-tr" role="row"><b role="cell">{a}</b><span role="cell">{b}</span><span role="cell">{c}</span></div>
              ))}
            </div>
          </section>

          <section className="sbn-sek">
            <h2>Alles als PDF. Jederzeit.</h2>
            <p className="sbn-lead">Deine Unterlagen gehören dir. Jede Person lädt ihre eigenen, die Leitung die ihrer Firma.</p>
            <div className="sbn-k3">
              {PDFS.map(([t, p]) => (
                <article key={t} className="sbn-karte"><span className="dtn-pdf"><Datei />PDF</span><h3>{t}</h3><p>{p}</p></article>
              ))}
            </div>
          </section>

          <section className="sbn-sek">
            <h2>Deine Rechte, direkt in der App.</h2>
            <div className="sbn-k3">
              <article className="sbn-karte"><h3>Einsehen</h3><p>In den Einstellungen unter Datenschutz siehst du, was über dich gespeichert ist.</p></article>
              <article className="sbn-karte"><h3>Herunterladen</h3><p>Du lädst deine Daten als Datei herunter, ohne Anfrage und ohne Wartezeit.</p></article>
              <article className="sbn-karte"><h3>Löschen</h3><p>Du löschst dein Konto selbst. Konto, Profilbild, Hinweise und Push-Kennungen sind sofort weg.</p></article>
            </div>
            <p className="sbn-fuss">Arbeitszeiten für eine Firma bleiben bei der Firma, solange das Gesetz es verlangt: nach dem Mindestlohngesetz zwei Jahre, für Steuer und Lohn länger.</p>
            <SbnMehr links={[["/sicherheit", "So bleibt das Protokoll fälschungssicher"], ["/konto-loeschen", "Konto löschen"], ["/datenschutz", "Datenschutzerklärung"]]} />
          </section>

          <SbnFragen titel="Häufige Fragen zu deinen Daten." fragen={FRAGEN} />
        </div>
        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
