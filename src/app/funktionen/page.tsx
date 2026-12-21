import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import FunktionenShow from "@/components/site/FunktionenShow";
import ZoomShot from "@/components/ZoomShot";
import SiteChat from "@/components/SiteChat";
import { SITE_URL } from "@/lib/siteurl";


export const metadata: Metadata = {
  title: `Funktionen — ${BRAND.name}`,
  description:
    "Alle Funktionen von Stundello in zehn Gruppen: Start & Zeiten, Pläne & Putzpläne, Protokoll & Prüfsicherheit, Berichte, Team & Chat, Formulare & Material, Abwesenheiten, Lohn & Steuer, Ausgaben & Belegscan, KI-Steuerung.",
  alternates: { canonical: "/funktionen" },
  openGraph: {
    type: "website",
    url: "/funktionen",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Funktionen — ${BRAND.name}`,
    description:
      "Starten, planen, dokumentieren, abrechnen — alles in einer App. Zehn Gruppen, je Funktion ein Satz.",
    images: [{ url: "/og-stundello.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

type Feature = { title: string; text: string };
type Group = {
  title: string;
  intro: string;
  screen?: { img: string; alt: string; title: string; text: string };
  features: Feature[];
  link?: { href: string; label: string };
};

const groups: Group[] = [
  {
    title: "Start & Zeiten",
    intro: "Ein Klick am Einsatzort — Zeit und Standort sind erfasst, der Rest läuft von selbst.",
    screen: {
      img: "/screens/pause.png",
      alt: "Stundello Arbeitsuhr mit laufender Pause",
      title: "Arbeitsuhr mit Pausen",
      text: "Ein Klick startet, ein Klick pausiert — die Pause steht als eigene Zeile im Stundenzettel.",
    },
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
    intro: "Einmal anlegen, was wann wo zu tun ist — die Einsätze entstehen von selbst.",
    screen: {
      img: "/screens/kalender.png",
      alt: "Stundello Monats-Kalender mit Team-Planung",
      title: "Putzpläne & Monats-Kalender",
      text: "Wiederkehrende Pläne je Objekt erzeugen die Einsätze von selbst — der Monat auf einen Blick.",
    },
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
    intro: "Firma anlegen, Team einladen, kurze Wege — alles in derselben App.",
    screen: {
      img: "/screens/chat.png",
      alt: "Stundello Team-Chat",
      title: "Team-Chat",
      text: "Kurze Wege im Team — Nachrichten dort, wo auch die Einsätze stehen.",
    },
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

export default function FunktionenPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
    <main className="mx-auto w-full max-w-[1240px] px-5 sm:px-8 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <FunktionenShow />

      {/* 21.12.2026: Film „Im Büro am Rechner" — echte Aufnahme, davor die echte App als eigenes Fenster. */}
      <section className="mt-20 sm:mt-24" aria-label="Stundello im Büro am Rechner">
        <h2 className="max-w-2xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
          Im Büro am Rechner.
        </h2>
        <p className="mt-4 max-w-xl text-[17px] leading-[1.5] text-soft">
          Heute, Plan, Team und Objekte in einem Fenster. Am Rechner genauso wie auf dem Handy.
        </p>
        <figure className="mt-10 overflow-hidden rounded-card sm:mt-12">
          <video
            className="block aspect-video w-full object-cover"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster="/media/buero/buero-desktop-poster.jpg"
            aria-label="Stundello am Rechner im Büro: Heute, Plan, Team und Objekte"
          >
            <source src="/media/buero/buero-desktop-m.mp4" type="video/mp4" media="(max-width: 860px)" />
            <source src="/media/buero/buero-desktop.mp4" type="video/mp4" />
          </video>
        </figure>
      </section>

      {/* Alles Weitere zum Aufklappen: vollständig, ohne dass man daran vorbeiscrollen muss. */}
      <section className="fs-all site-keep" id="ki-steuerung">
        <h2>Weitere Funktionen.</h2>
        {groups.map((g) => (
          <details key={g.title}>
            <summary>{g.title}</summary>
            <p>{g.intro}</p>
            <ul>{g.features.map((f) => <li key={f.title}><b>{f.title}</b>{f.text}</li>)}</ul>
            {g.link ? <Link href={g.link.href}>{g.link.label} →</Link> : null}
          </details>
        ))}
      </section>

      {/* Spiel-System (Gamification) — von der Startseite hierher
          gezogen (Nr. 117, 12.12.2026); die Info-Leiste der Startseite
          verlinkt auf diese Sektion. */}
      <section id="spiel" className="mt-20 scroll-mt-28 sm:mt-24">
        <h2 className="max-w-2xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
          Motivation, die man sieht.
        </h2>
        <p className="mt-4 max-w-xl text-[17px] leading-[1.5] text-soft">
          Coins für gute Arbeit — dazu Pokale, Level und echte Prämien.
        </p>
        <div className="mt-12 grid items-start gap-10 md:grid-cols-2">
          <div className="mx-auto w-full max-w-[300px]">
            <ZoomShot src="/screens/fortschritt.png" alt="Stundello Fortschritt: Level, Coins, Pokale und Prämien" />
          </div>
          <div className="flex flex-col gap-4">
            {[
              { t: "Coins für echte Leistung", d: "Für jede Schicht, automatisch gezählt." },
              { t: "Pokale & Level", d: "Meilensteine, die man sieht." },
              { t: "Prämien von der Firma", d: "Gutschein, Extra-Pause oder Bonus." },
              { t: "Rangliste nur auf Wunsch", d: "Standardmäßig aus." },
            ].map((c) => (
              <article key={c.t} className="rounded-card bg-fill p-6">
                <h3 className="text-section font-bold tracking-tight">{c.t}</h3>
                <p className="mt-1.5 text-[17px] leading-[1.5] text-soft">{c.d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <CtaBand />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
