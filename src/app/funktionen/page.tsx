import type { Metadata } from "next";
import FunktionenIndex from "@/components/neu/FunktionenIndex";
import Gesichter from "@/components/neu/Gesichter";
import { Buehne, Karten, Kopf, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Tagesfilm from "@/components/neu/Tagesfilm";
import NeuRechner from "@/components/neu/NeuRechner";
import Iphone from "@/components/site/Iphone";
import SiteSchild from "@/components/site/SiteSchild";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import { MARKT_WEBSITE } from "@/lib/market-switch";
import { signQr } from "@/lib/signs-qr";
import { SITE_URL } from "@/lib/siteurl";

export const metadata: Metadata = {
  title: `Funktionen — ${BRAND.name}`,
  description:
    "Alle Funktionen von Stundello in zehn Gruppen: Zeiten, Pläne und Putzpläne, Protokoll, Berichte, Team und Chat, Abwesenheiten, Lohn und Steuer, KI-Steuerung.",
  alternates: { canonical: "/funktionen" },
  openGraph: {
    type: "website",
    url: "/funktionen",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Funktionen — ${BRAND.name}`,
    description:
      "Starten, planen, dokumentieren, abrechnen — alles in einer App. Zehn Gruppen, je Funktion ein Satz.",
    images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
  },
};

type Feature = { title: string; text: string };
type Group = {
  title: string;
  intro: string;
  features: Feature[];
  link?: { href: string; label: string };
};

const groups: (Group & { icon: string })[] = [
  {
    title: "Start & Zeiten",
    icon: "uhr",
    intro: "Ein Klick am Einsatzort — Zeit und Standort sind erfasst, der Rest läuft von selbst.",
    features: [
      {
        title: "Start mit Standort",
        text: "Zeit und Ort werden nur im Moment des Schichtstarts erfasst — als Nachweis, ohne Dauer-Tracking.",
      },
      {
        title: "Heute-Ansicht",
        text: "Stundenzettel-Karte, laufende Session und offene Aufgaben — jede Schicht beginnt hier.",
      },
      {
        title: "Pausen & Fahrzeiten",
        text: "Beides wird automatisch von der Arbeitszeit abgezogen und im Bericht getrennt gezeigt.",
      },
      {
        title: "Offline starten",
        text: "Ohne Netz wird der Start auf dem Gerät gespeichert, ehrlich markiert und später synchronisiert.",
      },
    ],
  },
  {
    title: "Pläne & Putzpläne",
    icon: "kalender",
    intro: "Einmal anlegen, was wann wo zu tun ist — die Einsätze entstehen von selbst.",
    features: [
      {
        title: "Betreiber-Heute",
        text: "Wer ist da, was läuft, wer pausiert — der Chef sieht den Tag, ohne nachzufragen.",
      },
      {
        title: "Live-Stunden je Mitarbeiter",
        text: "Heute, Woche, Monat — die Stunden deines Teams aktualisieren sich von selbst.",
      },
      {
        title: "Plan-Ist-Abgleich",
        text: "Plan gegen Wirklichkeit, automatisch: zu spät, früher gegangen, Einsatz fehlt — auf einen Blick.",
      },
      {
        title: "Vertretung auf Knopfdruck",
        text: "Jemand fällt aus? Stundello schlägt die Vertretung vor, der Admin bestätigt mit einem Klick.",
      },
    ],
  },
  {
    title: "Protokoll & Prüfsicherheit",
    icon: "schloss",
    intro: "Jeder Eintrag ist verkettet und prüfbar — Änderungen bleiben für immer sichtbar.",
    features: [
      {
        title: "Session-Story",
        text: "Foto, Notiz, Standort, Zeit — jeder Moment der Schicht bleibt als Verlauf im Bericht.",
      },
      {
        title: "Rundgang mit Foto-Bericht",
        text: "Objekt ablaufen, Fotos sammeln — Stundello fasst alles zu einem Bericht zusammen.",
      },
      {
        title: "Fälschungssicheres Protokoll",
        text: "Jede Prüfsumme enthält die des Vorgängers — eine Lücke in der Kette fällt sofort auf.",
      },
      {
        title: "Arbeitsschein mit Unterschrift",
        text: "Der Kunde unterschreibt den Bericht direkt auf dem Handy — beide Unterschriften landen im PDF.",
      },
    ],
    link: { href: "/sicherheit", label: "So funktioniert die Prüfsicherheit" },
  },
  {
    title: "Berichte",
    icon: "dokumente",
    intro: "Aus Zeiten und Rundgängen werden Nachweise, die du verschickst — nicht zusammensuchst.",
    features: [
      {
        title: "Kunden-Berichte als PDF",
        text: "Bericht je Objekt und Zeitraum zusammenstellen und direkt an den Kunden senden.",
      },
      {
        title: "Gleiche Sicht für den Kunden",
        text: "Deine Auftraggeber sehen dieselben Berichte in ihrem eigenen Zugang — nur ihre Objekte.",
      },
      {
        title: "Verträge & Rechnungen",
        text: "Verträge liegen bereit, und aus freigegebenen Zeiten entsteht mit einem Klick die Rechnung.",
      },
      {
        title: "Versand-Protokoll",
        text: "Der Admin sieht, welcher Bericht wann an welchen Kunden ging — nichts geht verloren.",
      },
    ],
  },
  {
    title: "Team & Chat",
    icon: "team",
    intro: "Firma anlegen, Team einladen, kurze Wege — alles in derselben App.",
    features: [
      {
        title: "Team & Rollen",
        text: "Firma anlegen, Team per Link, Code oder Mail einladen — die Rolle kommt automatisch mit.",
      },
      {
        title: "Einladung per Mail",
        text: "Jede Einladung bringt Zugangs-ID und Start-Passwort mit — einsteigen ohne Rückfragen.",
      },
      {
        title: "Aufgaben mit Bereichen",
        text: "Jede Aufgabe zerfällt in Bereiche: abhaken, Foto dazu, Fortschritt sehen.",
      },
      {
        title: "Demo ansehen",
        text: "Erst unverbindlich reinschauen: Die Demo zeigt die App mit Beispiel-Daten, ohne Konto.",
      },
    ],
  },
  {
    title: "Formulare & Material",
    icon: "aufgaben",
    intro: "Checklisten und Bestellungen ohne Zettel — ausgefüllt, fotografiert, abgelegt.",
    features: [
      {
        title: "Formulare & Checklisten",
        text: "Bereichs-Checklisten je Objekt — abhaken statt Formulare wälzen.",
      },
      {
        title: "Material-Bestellungen",
        text: "Fehlt etwas am Objekt, bestellt die Kraft es direkt aus der App — der Admin sieht es sofort.",
      },
      {
        title: "Schicht-Kommentare",
        text: "Am Schichtende kurz festhalten, wie es war — zum Beispiel der Verschmutzungsgrad.",
      },
    ],
  },
  {
    title: "Abwesenheiten",
    icon: "sanduhr",
    intro: "Urlaub und Krankmeldungen laufen über die App — genehmigt ist genehmigt, für alle sichtbar.",
    features: [
      {
        title: "Urlaub & Krank",
        text: "Antrag stellen, Admin entscheidet — der Kalender und die Planung wissen sofort Bescheid.",
      },
      {
        title: "Verfügbarkeiten",
        text: "Jede Kraft hinterlegt, wann sie kann — die Planung greift darauf zu, statt zu raten.",
      },
    ],
  },
  {
    title: "Lohn- & Steuer-Vorbereitung",
    icon: "geld",
    intro: "Stundello bereitet alles für Lohnbüro und Steuerberater vor — ehrlich benannt, nicht zertifiziert versprochen.",
    features: [
      {
        title: "Lohn-Export mit Zuschlägen",
        text: "Freigegebene Zeiten als Export fürs Lohnbüro — Nacht-, Sonntags- und Feiertags-Zuschläge aufgeschlüsselt.",
      },
      {
        title: "Export für den Steuerberater",
        text: "Zeiten und Ausgaben als PDF oder CSV im Paket — dein Steuerberater bekommt alles in einem Rutsch.",
      },
      {
        title: "Geld-Überblick",
        text: "Einnahmen, Ausgaben und offene Posten der Firma auf einen Blick.",
      },
    ],
  },
  {
    title: "Ausgaben & Belegscan",
    icon: "rechnung",
    intro: "Beleg fotografieren, Betrag steht schon da — der Admin prüft nur noch.",
    features: [
      {
        title: "Ausgaben erfassen",
        text: "Putzmittel, Geräte, Fahrtkosten, Material — Betrag, Kategorie, Datum, fertig.",
      },
      {
        title: "Belegscan per Foto",
        text: "Die Kamera liest Betrag, Datum und Händler vom Beleg — was nicht erkannt wird, bleibt leer statt erfunden.",
      },
      {
        title: "Monats-Überblick",
        text: "Ausgaben je Monat und Kategorie — und sie fließen in den Steuer-Export mit ein.",
      },
    ],
  },
  {
    title: "KI-Steuerung",
    icon: "nello",
    intro: "Hinschreiben oder sagen, was passieren soll — die KI legt es zur Bestätigung vor.",
    features: [
      {
        title: "KI-Eingabefeld",
        text: "Ein Satz genügt: Stundello macht daraus Einsätze, Aufgaben und Pläne — du bestätigst nur noch.",
      },
      {
        title: "Eigene KI verbinden",
        text: "Claude, ChatGPT oder Gemini mit Stundello verbinden: anmelden, erlauben, jederzeit trennbar.",
      },
    ],
    link: { href: "/konnektoren", label: "Mehr zu Konnektoren & MCP" },
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/funktionen`,
  name: `Funktionen — ${BRAND.name}`,
  url: `${SITE_URL}/funktionen`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

/** Was im Arbeitstag oben nicht vorkommt: der Akku-Sauger, dann echte Bildschirme der iPhone-App (31.12.2026) mit Überschrift und Satz. */
const REGAL: [bild: string, h: string, p: string][] = [["", "site.fs.geraete", "site.fs.geraete.p"], ["aufgaben", "site.vid.4.tab", "site.vid.4.t"], ["freigaben", "site.nz.zeit.h", "site.film.4.text"], ["stunden", "site.vid.3.tab", "site.vid.3.t"]];
const REST = ["wissen", "vertraege", ...(MARKT_WEBSITE ? ["markt"] : [])];
const SPIEL = [
  { z: "geld", h: "Coins für echte Leistung", p: "Für jede Schicht, automatisch gezählt." },
  { z: "pokal", h: "Pokale & Level", p: "Meilensteine, die man sieht." },
  { z: "wunsch", h: "Prämien von der Firma", p: "Gutschein, Extra-Pause oder Bonus." },
  { z: "team", h: "Rangliste nur auf Wunsch", p: "Standardmäßig aus." },
];

/** Funktionen im neuen Stil (Stefan, 31.12.2026): ein Arbeitstag zum Durchscrollen, dann die übrigen Bereiche, der Rechner im Büro, alle Funktionen nach Gruppen, das Türschild. */
export default async function FunktionenPage() {
  const { t } = await getServerT();
  /* eslint-disable @next/next/no-img-element */
  return (
    <Seite ld={jsonLd}>
      <Kopf h1={t("site.fs.h")} grau={t("site.neu.fk.h2")} satz={t("site.neu.fk.p")} tasten={[["/register?von=funktionen", t("site.cta.start")], ["/preise", t("site.nav.preise")]]} />
      <Tagesfilm />
      <Teil h={t("site.neu.fk.rest")} hell={t("site.neu.fk.rest2")} grau>
        <div className={s.regal}>
          {REGAL.map(([b, h, p]) => <article key={h}><h3>{t(h)}</h3><p>{t(p)}</p><div aria-hidden>{!b ? <><img data-frei src="/media/neu/geraete/sauger.webp" width={875} height={1655} alt="" loading="lazy" draggable={false} /><span data-schild><Gesichter wer={["Lena"]} size={34} /><span><b>Akku-Sauger</b>Lena · Praxis Dr. Sommer</span></span></> : <Iphone src={`/media/neu/app/handy-${b}.webp?v=6`} />}</div></article>)}
        </div>
        <Karten karten={REST.map((k) => ({ h: t(`site.fs.${k}`), p: t(`site.fs.${k}.p`) }))} />
      </Teil>
      <Teil h={t("site.neu.fk.buero")} hell={t("site.neu.fk.buero2")}>
        {/* Das Video der alten Seite bleibt (Stefan, 31.12.2026), darunter das Fenster zum Ansehen. */}
        <video className={s.video} autoPlay muted loop playsInline preload="metadata" width={1600} height={900} poster="/media/buero/buero-desktop-poster.webp?v=11" aria-label="Stundello am Rechner im Büro: Heute, Plan, Team und Objekte">
          <source src="/media/buero/buero-desktop-m.mp4?v=11" type="video/mp4" media="(max-width: 860px)" />
          <source src="/media/buero/buero-desktop.mp4?v=11" type="video/mp4" />
        </video>
        <Buehne hoch>
          <NeuRechner titel={t("site.neu.fk.buero")} />
        </Buehne>
      </Teil>
      <Teil h="Alle Funktionen." hell="Zehn Gruppen, je Funktion ein Satz." grau id="ki-steuerung"><FunktionenIndex gruppen={groups} /></Teil>
      <Teil h="Motivation, die man sieht." hell="Coins für gute Arbeit, dazu Pokale, Level und echte Prämien." id="spiel"><Karten spalten={4} karten={SPIEL} /></Teil>
      <div className={s.schild}><SiteSchild qr={signQr(`${SITE_URL}/r/muster`)} /></div>
    </Seite>
  );
}
