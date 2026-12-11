import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, PhoneShot, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Funktionen — ${BRAND.name}`,
  description:
    "Alle Funktionen von Schifta in zehn Gruppen: Start & Zeiten, Pläne & Putzpläne, Protokoll & Prüfsicherheit, Berichte, Team & Chat, Formulare & Material, Abwesenheiten, Lohn & Steuer, Ausgaben & Belegscan, KI-Steuerung.",
  alternates: { canonical: "/funktionen" },
  openGraph: {
    type: "website",
    url: "/funktionen",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Funktionen — ${BRAND.name}`,
    description:
      "Starten, planen, dokumentieren, abrechnen — alles in einer App. Zehn Gruppen, je Funktion ein Satz.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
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
    intro: "Ein Tipp am Einsatzort — Zeit und Standort sind erfasst, der Rest läuft von selbst.",
    screen: {
      img: "/screens/pause.png",
      alt: "Schifta Arbeitsuhr mit laufender Pause",
      title: "Arbeitsuhr mit Pausen",
      text: "Ein Tipp startet, ein Tipp pausiert — die Pause steht als eigene Zeile im Stundenzettel.",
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
      alt: "Schifta Monats-Kalender mit Team-Planung",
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
        text: "Jemand fällt aus? Schifta schlägt die Vertretung vor, der Admin bestätigt mit einem Tipp.",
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
        text: "Objekt ablaufen, Fotos sammeln — Schifta fasst alles zu einem Bericht zusammen.",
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
        text: "Verträge liegen bereit, und aus freigegebenen Zeiten entsteht per Tipp die Rechnung.",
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
      alt: "Schifta Team-Chat",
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
    intro: "Schifta bereitet alles für Lohnbüro und Steuerberater vor — ehrlich benannt, nicht zertifiziert versprochen.",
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
        text: "Ein Satz genügt: Schifta macht daraus Einsätze, Aufgaben und Pläne — du bestätigst nur noch.",
      },
      {
        title: "Eigene KI verbinden",
        text: "Claude, ChatGPT oder Muse per MCP an deine Firmendaten — mit Token, jederzeit widerrufbar.",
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
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <PageHero
        title="Alles in einer App."
        text="Starten, planen, dokumentieren, abrechnen — ohne zweite App, ohne Zettel. Zehn Gruppen, je Funktion ein Satz."
      />

      {groups.map((g) => (
        <section key={g.title} className="mt-20 border-t border-divider pt-14 sm:mt-24">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{g.title}</h2>
          <p className="mt-3 max-w-xl text-[16px] leading-[1.55] text-soft">{g.intro}</p>

          {g.screen ? (
            <article className="mt-12 grid items-center gap-8 md:grid-cols-2">
              <div className="mx-auto w-full max-w-[300px]">
                <PhoneShot src={g.screen.img} alt={g.screen.alt} />
              </div>
              <div>
                <h3 className="text-2xl font-bold leading-[1.08] tracking-tight sm:text-3xl">
                  {g.screen.title}
                </h3>
                <p className="mt-3 max-w-md text-[16px] leading-[1.55] text-soft">{g.screen.text}</p>
              </div>
            </article>
          ) : null}

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.features.map((f) => (
              <article key={f.title} className="rounded-card p-7 ring-1 ring-line">
                <h3 className="text-section font-bold tracking-tight">{f.title}</h3>
                <p className="mt-2 text-[15px] leading-[1.55] text-soft">{f.text}</p>
              </article>
            ))}
          </div>

          {g.link ? (
            <p className="mt-8">
              <Link
                href={g.link.href}
                className="text-[15px] font-semibold text-primary transition hover:text-primary/75"
              >
                {g.link.label} →
              </Link>
            </p>
          ) : null}
        </section>
      ))}

      <CtaBand />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
