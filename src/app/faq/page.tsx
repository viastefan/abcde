import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Fragen & Antworten — ${BRAND.name}`,
  description:
    "Echte Fragen zu Schifta, kurz beantwortet: Installation, Kosten-Einstieg, Prüfsicherheit, Lohnbüro, Wechsel von PlanD, Standort und Offline-Betrieb.",
  alternates: { canonical: "/faq" },
  openGraph: {
    type: "website",
    url: "/faq",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Fragen & Antworten — ${BRAND.name}`,
    description: "Alles Wichtige zu Schifta — ohne Kleingedrucktes.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

type FaqGroup = { title: string; items: { q: string; a: string }[] };

const groups: FaqGroup[] = [
  {
    title: "Start & Installation",
    items: [
      {
        q: "Was ist Schifta?",
        a: "Schifta ist eine Zeiterfassungs-App für jeden Beruf: Schicht starten mit einem Tipp am Einsatzort — Zeit und Standort werden erfasst, Pausen inklusive. Dazu kommen Kalender und Schichtplanung, Aufgaben, Rundgang-Dokumentation mit Foto und KI-Bericht, Verträge und Rechnungen. Schifta läuft als Web-App direkt im Browser — ohne Download, auf Handy, Tablet und Computer.",
      },
      {
        q: "Wie installiere ich die App?",
        a: "Gar nicht aus einem Store: Du öffnest Schifta im Browser und legst sie auf den Startbildschirm — dann startet sie wie eine eigene App. Die Versionen für App Store und Google Play sind in Vorbereitung; bis dahin ist die Web-App der schnellste Weg.",
      },
      {
        q: "Für wen ist Schifta?",
        a: "Für alle, die unterwegs oder an wechselnden Einsatzorten arbeiten — zum Beispiel Reinigung, Handwerk, Pflege, Bau und Gastronomie. Besonders stark ist Schifta auf Reinigung zugeschnitten: mit Putzplänen je Objekt, Rundgang-Dokumentation mit Fotos und Kontrollen, die auch Auftraggeber je Objekt einsehen können.",
      },
      {
        q: "Funktioniert Schifta auch ohne Internet?",
        a: "Ja. Start ohne Verbindung werden auf deinem Gerät gespeichert, offen als „offline erfasst“ markiert und automatisch synchronisiert, sobald du wieder Netz hast.",
      },
    ],
  },
  {
    title: "Kosten",
    items: [
      {
        q: "Was kostet Schifta?",
        a: "Der Start ist kostenlos — direkt im Browser, ohne Kreditkarte und ohne Download. Preise für Team-Funktionen sind noch nicht festgelegt; wir zeigen keine Preise, die nicht gelten. Sobald sie feststehen, stehen sie offen auf der Preis-Seite.",
      },
      {
        q: "Muss ich erst eine Demo buchen?",
        a: "Nein. Du registrierst dich, legst deine Firma an und dein erster Einsatz läuft — ganz ohne Verkaufsgespräch. Wer erst nur schauen will, öffnet die Demo in der App: Beispiel-Daten, kein Konto nötig.",
      },
    ],
  },
  {
    title: "Nachweis & Sicherheit",
    items: [
      {
        q: "Was heißt „fälschungssicher“ konkret?",
        a: "Jeder Eintrag im Arbeitsprotokoll trägt eine Prüfsumme, die die des vorherigen Eintrags enthält — wie eine Kette. Wird ein Eintrag nachträglich verändert, bricht die Kette an genau dieser Stelle, und die App zeigt das an. Jeder Kunden-Bericht trägt außerdem seine Prüf-ID.",
      },
      {
        q: "Wird mein Standort dauerhaft überwacht?",
        a: "Nein. Der Standort wird nur in dem Moment erfasst, in dem du deine Schicht startest oder beendest — als Nachweis, dass du am Einsatzort warst. Einen Live-Standort gibt es nur, wenn du ihn für deine laufende Schicht selbst freigibst — und nur, solange deine Schicht läuft.",
      },
      {
        q: "Wer sieht meine Zeiten?",
        a: "Nur du und der Admin deiner Firma. Auftraggeber (Clients) sehen ausschließlich ihre eigenen Objekte und deren Kontrollen — keine Zeiten und keine Team-Daten.",
      },
      {
        q: "Wo liegen meine Daten?",
        a: "Dateien und Exporte werden in Frankfurt am Main gespeichert — in der EU, unter DSGVO. In den Einstellungen siehst du jederzeit, was über dich gespeichert ist, lädst deine Daten herunter oder löschst dein Konto.",
      },
    ],
  },
  {
    title: "Alltag & Lohnbüro",
    items: [
      {
        q: "Wie werden Pausen gezählt?",
        a: "Du stoppst die Pause in der laufenden Session per Tipp. Pausenzeiten werden automatisch von der Arbeitszeit abgezogen und im Bericht getrennt ausgewiesen — genauso wie Fahrzeiten.",
      },
      {
        q: "Kann ich meine Zeiten exportieren?",
        a: "Ja. Deine Zeiten lassen sich als PDF oder CSV exportieren — inklusive der Session-Story mit Fotos und Notizen. Aus freigegebenen Zeiten entsteht per Tipp die Rechnung.",
      },
      {
        q: "Ersetzt Schifta mein Lohnbüro?",
        a: "Nein — Schifta bereitet die Lohnabrechnung vor: Der Lohn-Export schlüsselt Nacht-, Sonntags- und Feiertags-Zuschläge auf und geht ans Lohnbüro. Er ist bewusst nicht als zertifizierte Abrechnung ausgezeichnet. Für den Steuerberater gibt es einen eigenen Export mit Zeiten und Ausgaben.",
      },
    ],
  },
  {
    title: "Wechsel & KI",
    items: [
      {
        q: "Ich nutze PlanD — wie wechsle ich?",
        a: "Du startest Schifta einfach parallel: kostenlos registrieren, Firma anlegen, Putzpläne und Objekte einrichten, Team einladen. Kein Verkaufsgespräch, keine Wartezeit — und du entscheidest erst, wenn alles läuft.",
      },
      {
        q: "Brauche ich eine eigene KI für Schifta?",
        a: "Nein. Der Assistent ist eingebaut: Du tippst oder sprichst ins Eingabefeld, Schifta legt Einsätze, Aufgaben und Berichte zur Bestätigung vor. Wer schon eine eigene KI nutzt — Claude, ChatGPT oder Muse — kann sie zusätzlich per MCP mit den Firmendaten verbinden.",
      },
    ],
  },
];

const allFaqs = groups.flatMap((g) => g.items);

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": `${SITE_URL}/faq`,
  url: `${SITE_URL}/faq`,
  inLanguage: "de",
  mainEntity: allFaqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

export default function FaqPage() {
  return (
    <div className={siteScopeClass}>
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <SiteHeader />

      <PageHero
        title="Fragen, kurz beantwortet."
        text="Echte Fragen aus dem Produkt — Installation, Kosten, Prüfsicherheit, Lohnbüro und der Wechsel von PlanD."
      />

      {groups.map((g) => (
        <section key={g.title} className="mt-16 border-t border-divider pt-12 sm:mt-20">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{g.title}</h2>
          <div className="mt-10 grid gap-x-10 md:grid-cols-2">
            {g.items.map((f) => (
              <article key={f.q} className="border-t-2 border-ink py-7">
                <h3 className="text-section font-bold tracking-tight">{f.q}</h3>
                <p className="mt-2 text-[15px] leading-[1.55] text-soft">{f.a}</p>
              </article>
            ))}
          </div>
        </section>
      ))}

      <section className="mt-16 border-t border-divider pt-12 sm:mt-20">
        <p className="max-w-xl text-[16px] leading-[1.55] text-soft">
          Deine Frage fehlt?{" "}
          <Link href="/kontakt" className="font-semibold text-primary transition hover:text-primary/75">
            Schreib uns im Chat
          </Link>{" "}
          — Stefan und Ramon antworten persönlich.
        </p>
      </section>

      <CtaBand />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
