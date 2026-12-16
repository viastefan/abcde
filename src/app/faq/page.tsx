import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { EINRICHTUNG_EUR, STAFFEL_AB, einstieg, euro, monatspreis, proKopf } from "@/lib/tarif";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Fragen & Antworten — ${BRAND.name}`,
  description:
    "Echte Fragen zu Schifta, kurz beantwortet: Installation, Preise, KI inklusive, Prüfsicherheit, Lohnbüro, Wechsel von einem anderen Tool, Standort und Offline-Betrieb.",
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
        a: "Schifta ist Schichtplanung für Reinigungsfirmen und alle, die an wechselnden Einsatzorten arbeiten: Einsätze planen, Schicht mit einem Tipp am Objekt starten, Zeit und Pausen werden festgehalten. Dazu kommen Kalender und Schichtplanung, Aufgaben, Rundgang-Dokumentation mit Foto und KI-Bericht, Verträge und Rechnungen. Schifta läuft als Web-App direkt im Browser — ohne Download, auf Handy, Tablet und Computer.",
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
        a: `Der Start ist kostenlos. Plus kostet ${euro(proKopf("team") ?? 0)} je Mitarbeiter im Monat, Ultra ${euro(proKopf("ultra") ?? 0)}. Der Mindestpreis liegt bei ${euro(einstieg("team"))} bzw. ${euro(einstieg("ultra"))}, ab dem ${STAFFEL_AB}. Mitarbeiter wird es günstiger. Dazu kommt einmalig die Einrichtung: ${euro(EINRICHTUNG_EUR.team)} bzw. ${euro(EINRICHTUNG_EUR.ultra)}. Bei 15 Mitarbeitern sind das ${euro(monatspreis("team", 15))} oder ${euro(monatspreis("ultra", 15))} im Monat. Zahlst du jährlich, sind zwei Monate gratis. Alle Preise netto.`,
      },
      {
        q: "Wer zählt als Mitarbeiter?",
        a: "Nur wer im Einsatz arbeitet. Inhaber, Disposition und eingeladene Kunden zählen nie mit — Schifta zählt das selbst, du musst nichts melden.",
      },
      {
        q: "Kostet die KI extra?",
        a: "Nein. Die KI ist in Plus und Ultra enthalten: Du schreibst einen Satz, sie legt Einsatz, Aufgabe oder Nachricht zur Bestätigung an. Ultra plant zusätzlich selbst ein, wer welchen Einsatz übernimmt, und schlägt Ersatz vor.",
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
        q: "Kann mein Kunde mitsehen?",
        a: "Ja, wenn du ihn einlädst. Er sieht seine eigenen Objekte und deren Kontrollen und kann selbst eine Kontrolle erfassen — keine Zeiten und keine Team-Daten.",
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
        q: "Ich nutze schon ein anderes Tool — wie wechsle ich?",
        a: "Eine automatische Übernahme aus anderen Tools gibt es noch nicht. Darum der Wechsel-Check: Du schickst uns deinen heutigen Plan als Liste, Tabelle oder Foto, wir zeigen dir, wie er in Schifta aussieht, und richten die ersten Objekte mit dir ein — kostenlos. Starten kannst du parallel, ohne Verkaufsgespräch.",
      },
      {
        q: "Brauche ich eine eigene KI für Schifta?",
        a: "Nein. Der Assistent ist eingebaut: Du tippst oder sprichst ins Eingabefeld, Schifta legt Einsätze, Aufgaben und Berichte zur Bestätigung vor. Wer schon eine eigene KI nutzt — Claude, ChatGPT, Gemini oder Muse — kann sie zusätzlich per MCP mit den Firmendaten verbinden.",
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
      <SiteHeader />
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <PageHero
        title="Fragen, kurz beantwortet."
        text="Echte Fragen aus dem Produkt — Installation, Kosten, Prüfsicherheit, Lohnbüro und der Wechsel von einem anderen Tool."
      />

      {groups.map((g) => (
        <section key={g.title} className="mt-20 sm:mt-28">
          <h2>{g.title}</h2>
          <div className="mt-10 grid gap-x-10 md:grid-cols-2">
            {g.items.map((f) => (
              <article key={f.q} className="py-6">
                <h3>{f.q}</h3>
                <p className="mt-2 text-soft">{f.a}</p>
              </article>
            ))}
          </div>
        </section>
      ))}

      <section className="mt-20 sm:mt-28">
        <p className="max-w-xl text-soft">
          Deine Frage fehlt?{" "}
          <Link href="/kontakt" className="font-bold text-ink transition hover:opacity-70">
            Schreib uns
          </Link>
          , Stefan und Ramon antworten persönlich.
        </p>
      </section>

      <CtaBand />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
