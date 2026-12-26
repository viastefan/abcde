import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { GarantieParagraphen, Marker } from "@/components/Garantie";
import SicherKette from "@/components/site/SicherKette";
import SiteIcon from "@/components/site/SiteIcon";
import { SbnMehr } from "@/components/site/SeitenTeile";
import { SITE_URL } from "@/lib/siteurl";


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

/** Zeichen zu den Schutzmaßnahmen, in der Reihenfolge von `points`. */
const PUNKT_ZEICHEN = ["vertrag", "uhr", "standort", "schloss", "daten", "team"];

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

export default function SicherheitPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <PageHero
        title={
          <>
            Nachweis, der hält. <span className="text-faint">Auch später noch.</span>
          </>
        }
        text="Ein Stundenzettel lässt sich nachträglich ändern — das Stundello-Protokoll nicht unbemerkt. Jeder Eintrag ist in eine Prüfkette eingehängt, die jede Veränderung verrät."
      />

      <SicherKette schritte={chain} />

      {/* Sicherheit (Stefan, 23.12.2026): ohne Trennlinien. Die Garantie steht in einer ruhigen Karte mit Zeichen,
          Klauseln und Schutzmaßnahmen sind Karten wie auf /vergleich und /daten (`sbn`). */}
      <div className="sbn skh">
        <section className="skh-garantie">
          <SiteIcon name="kontrolle" size={52} />
          <div>
            <p className="skh-satz">
              Unsere Garantie: Dein Arbeitsprotokoll ist fälschungssicher —{" "}
              <Marker>jede nachträgliche Änderung bleibt für immer sichtbar.</Marker>
            </p>
            <p className="skh-sub">
              Das Schild „Fälschungssicher protokolliert“ steht im Protokoll deiner App und auf jedem
              Bericht, den deine Kunden bekommen.
            </p>
          </div>
        </section>

        {/* Garantie im Wortlaut — die Paragraphen (§ 1–§ 4) */}
        <section className="sbn-sek">
          <h2>Die Garantie im Wortlaut.</h2>
          <p className="sbn-lead">Vier kurze Klauseln — und nur das, was die Technik wirklich leistet.</p>
          <GarantieParagraphen />
        </section>

        {/* Die Punkte */}
        <section className="sbn-sek">
          <h2>Weitere Schutzmaßnahmen.</h2>
          <div className="sbn-k3">
            {points.map((p, i) => (
              <article key={p.title} className="sbn-karte">
                <SiteIcon name={PUNKT_ZEICHEN[i] ?? "kontrolle"} size={44} />
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </article>
            ))}
          </div>
          <SbnMehr links={[["/datenschutz", "Datenschutz im Detail"], ["/funktionen", "Protokoll & Berichte in den Funktionen"]]} />
        </section>
      </div>

      <CtaBand
        title="Dein Nachweis. Unverrückbar."
        text="Kostenlos starten — dein erstes fälschungssicheres Protokoll entsteht mit der ersten Schicht."
      />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
