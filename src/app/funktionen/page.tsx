import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PhoneShot, SiteFooter, SiteHeader, UpdateChip, siteScopeClass } from "@/components/SiteChrome";
import {
  IconCalendar,
  IconCompany,
  IconComposer,
  IconInvoice,
  IconPause,
  IconPin,
  IconStory,
  IconTasks,
  IconWalk,
} from "@/components/WebIcons";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Funktionen — ${BRAND.name}`,
  description:
    "Alle Funktionen von Schifta: Stempeln mit Standort, Putzpläne, Monats-Kalender, Rundgänge mit Foto-Bericht, Team-Chat, Formulare, Rechnungen — je Funktion ein Satz.",
  alternates: { canonical: "/funktionen" },
  openGraph: {
    type: "website",
    url: "/funktionen",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Funktionen — ${BRAND.name}`,
    description:
      "Stempeln, Planen, Dokumentieren, Abrechnen — alles in einer App. Je Funktion ein Satz.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

/** Funktionen mit echtem Screen — Bild rechts/links, ein Satz dazu. */
const screenFeatures = [
  {
    img: "/screens/heute.png",
    alt: "Schifta Heute-Ansicht mit Stundenzettel-Karte",
    title: "Heute-Ansicht",
    text: "Stundenzettel-Karte, laufende Session und offene Aufgaben — jede Schicht beginnt hier.",
  },
  {
    img: "/screens/kalender.png",
    alt: "Schifta Monats-Kalender mit Team-Planung",
    title: "Putzpläne & Monats-Kalender",
    text: "Wiederkehrende Pläne je Objekt erzeugen die Einsätze von selbst — der Monat auf einen Blick.",
  },
  {
    img: "/screens/pause.png",
    alt: "Schifta Stempeluhr mit laufender Pause",
    title: "Stempeluhr mit Pausen",
    text: "Ein Tipp stempelt, ein Tipp pausiert — die Pause steht als eigene Zeile im Stundenzettel.",
  },
  {
    img: "/screens/admin-heute.png",
    alt: "Schifta Betreiber-Heute-Ansicht",
    title: "Betreiber-Heute",
    text: "Wer ist da, was läuft, wer pausiert — der Chef sieht den Tag, ohne nachzufragen.",
  },
  {
    img: "/screens/chat.png",
    alt: "Schifta Team-Chat",
    title: "Team-Chat",
    text: "Kurze Wege im Team — Nachrichten dort, wo auch die Einsätze stehen.",
  },
];

/** Funktionen ohne eigenen Screen — Icon, Titel, ein Satz. */
const moreFeatures = [
  {
    icon: <IconPin />,
    title: "Stempeln mit Standort",
    text: "Zeit und Ort werden nur im Moment des Stempelns erfasst — als Nachweis, ohne Dauer-Tracking.",
  },
  {
    icon: <IconPause />,
    title: "Pausen & Fahrzeiten",
    text: "Beides wird automatisch von der Arbeitszeit abgezogen und im Bericht getrennt gezeigt.",
  },
  {
    icon: <IconStory />,
    title: "Session-Story",
    text: "Foto, Notiz, Standort, Zeit — jeder Moment der Schicht bleibt als Verlauf im Bericht.",
  },
  {
    icon: <IconWalk />,
    title: "Rundgang mit Foto-Bericht",
    text: "Objekt ablaufen, Fotos sammeln — Schifta fasst alles zu einem Bericht zusammen.",
  },
  {
    icon: <IconTasks />,
    title: "Aufgaben mit Bereichen",
    text: "Jede Aufgabe zerfällt in Bereiche: abhaken, Foto dazu, Fortschritt sehen.",
  },
  {
    icon: <IconCompany />,
    title: "Team & Rollen",
    text: "Firma anlegen, Team per Link, Code oder Mail einladen — die Rolle kommt automatisch mit.",
  },
  {
    icon: <IconCalendar />,
    title: "Abwesenheiten",
    text: "Urlaub und Krankmeldungen laufen über die App — genehmigt ist genehmigt, für alle sichtbar.",
  },
  {
    icon: <IconInvoice />,
    title: "Verträge & Rechnungen",
    text: "Verträge liegen bereit, und aus freigegebenen Zeiten entsteht per Tipp die Rechnung.",
  },
  {
    icon: <IconComposer />,
    title: "KI-Eingabefeld",
    text: "Hinschreiben, was passieren soll — Schifta macht daraus Einsätze und Aufgaben zur Bestätigung.",
  },
];

/** Gebaut (Bündel 8), geht mit dem nächsten Update live — ehrlich markiert. */
const nextUpdate = [
  {
    title: "Lohn-Export mit Zuschlägen",
    text: "Freigegebene Zeiten als Export fürs Lohnbüro — Nacht-, Sonntags- und Feiertags-Zuschläge aufgeschlüsselt.",
  },
  {
    title: "Arbeitsschein mit Unterschrift",
    text: "Der Kunde unterschreibt den Bericht direkt auf dem Handy — Mitarbeiter- und Kunden-Unterschrift im PDF.",
  },
  {
    title: "Plan-Ist-Abgleich",
    text: "Plan gegen Wirklichkeit, automatisch: zu spät, früher gegangen, Einsatz fehlt — auf einen Blick.",
  },
  {
    title: "Vertretung auf Knopfdruck",
    text: "Jemand fällt aus? Schifta schlägt die Vertretung vor, der Admin bestätigt mit einem Tipp.",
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
    <main className="mx-auto w-full max-w-6xl px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <section className="pt-14 sm:pt-20">
        <h1 className="max-w-4xl text-[40px] font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
          Alles in einer App.
        </h1>
        <p className="mt-6 max-w-xl text-[17px] leading-[1.55] text-soft">
          Stempeln, planen, dokumentieren, abrechnen — ohne zweite App, ohne Zettel.
        </p>
      </section>

      {/* Funktionen mit echtem Screen */}
      <section className="mt-16 flex flex-col gap-16 sm:mt-24 sm:gap-24">
        {screenFeatures.map((f, i) => (
          <article
            key={f.title}
            className={`grid items-center gap-8 md:grid-cols-2 ${i % 2 ? "md:[&>*:first-child]:order-2" : ""}`}
          >
            <div className="mx-auto w-full max-w-[300px]">
              <PhoneShot src={f.img} alt={f.alt} />
            </div>
            <div>
              <h2 className="text-3xl font-bold leading-[1.08] tracking-tight sm:text-4xl">
                {f.title}
              </h2>
              <p className="mt-3 max-w-md text-[16px] leading-[1.55] text-soft">{f.text}</p>
            </div>
          </article>
        ))}
      </section>

      {/* Weitere Funktionen als knappe Karten */}
      <section className="mt-20 border-t border-divider pt-16 sm:mt-28">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Und alles dazwischen.</h2>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {moreFeatures.map((f) => (
            <article key={f.title} className="rounded-card p-7 ring-1 ring-line">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-faint text-primary">
                {f.icon}
              </span>
              <h3 className="mt-6 text-section font-bold tracking-tight">{f.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-soft">{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Nächstes Update — gebaut, ehrlich markiert */}
      <section className="mt-20 rounded-card bg-secondary-soft p-8 sm:mt-28 sm:p-12">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Schon gebaut.</h2>
          <UpdateChip />
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {nextUpdate.map((f) => (
            <article key={f.title} className="rounded-card bg-paper p-7">
              <h3 className="text-section font-bold tracking-tight">{f.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-soft">{f.text}</p>
            </article>
          ))}
        </div>
        <p className="mt-8 text-[14px] font-medium text-soft">
          Diese vier Stücke sind fertig entwickelt und gehen mit dem nächsten Update live —{" "}
          <Link href="/register" className="font-semibold text-primary hover:text-primary/75">
            wer schon startet, bekommt sie automatisch dazu.
          </Link>
        </p>
      </section>

      <CtaBand />
      <SiteFooter />
    </main>
    </div>
  );
}
