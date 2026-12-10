import Link from "next/link";
import { BRAND } from "@/lib/brand";
import Logo from "@/components/Logo";
import AppPreview from "@/components/AppPreview";
import {
  IconCalendar,
  IconCompany,
  IconComposer,
  IconGlobe,
  IconInvoice,
  IconPause,
  IconPhone,
  IconPin,
  IconStory,
  IconTasks,
  IconWalk,
} from "@/components/WebIcons";

const professions = [
  "Reinigung",
  "Handwerk",
  "Pflege",
  "Bau",
  "Garten & Landschaft",
  "Gastronomie",
  "Hausmeister",
  "Sicherheit",
  "Lieferdienste",
  "Praxen & Büros",
];

const features = [
  {
    icon: <IconPin />,
    title: "Stempeln mit Standort",
    text: "Ein Tipp genügt: Beginn und Ende der Arbeit werden mit Zeit und Standort erfasst — direkt am Einsatzort.",
  },
  {
    icon: <IconPause />,
    title: "Pausen inklusive",
    text: "Pausen werden in der laufenden Session gestoppt und automatisch von der Arbeitszeit abgezogen.",
  },
  {
    icon: <IconStory />,
    title: "Session-Story",
    text: "Jeder Moment der Schicht — Foto, Notiz, Standort, Zeit — bleibt als Verlauf gespeichert und landet im Bericht.",
  },
  {
    icon: <IconWalk />,
    title: "Rundgang mit Foto-Bericht",
    text: "Objekt ablaufen, Fotos und Notizen sammeln: Schifta fasst den Rundgang zu einem Bericht zusammen und meldet ihn an die andere Seite.",
  },
  {
    icon: <IconTasks />,
    title: "Aufgaben mit Bereichen",
    text: "Jede Aufgabe zerfällt in Bereiche mit eigenem Icon. Abhaken, Foto dazu, Fortschritt sehen — erledigt.",
  },
  {
    icon: <IconCompany />,
    title: "Firmenbereich & Rollen",
    text: "Firma anlegen, Team per Link, Code oder Mail einladen — die Rolle kommt automatisch mit: Admins planen und weisen zu, Mitarbeitende stempeln und erledigen.",
  },
  {
    icon: <IconCalendar />,
    title: "Kalender",
    text: "Alle Einsätze und Schichten in einem Kalender — vom Admin gesetzt, für das ganze Team sichtbar.",
  },
  {
    icon: <IconInvoice />,
    title: "Verträge & Rechnungen",
    text: "Verträge liegen in der App bereit, und aus den erfassten Zeiten entsteht per Tipp die Rechnung.",
  },
  {
    icon: <IconComposer />,
    title: "KI-Eingabefeld",
    text: "Einfach hinschreiben, was passieren soll — Schifta macht daraus Einsätze und Aufgaben, zur Bestätigung vorgelegt.",
  },
];

const steps = [
  {
    nr: "1",
    title: "Einstempeln",
    text: "Am Einsatzort ein Tipp: Zeit und Standort sind erfasst, die Session läuft.",
  },
  {
    nr: "2",
    title: "Arbeiten",
    text: "Pausen, Momente, Rundgänge und Aufgaben laufen in der Session mit — alles an einem Ort.",
  },
  {
    nr: "3",
    title: "Fertig",
    text: "Zeiten sind dokumentiert, Berichte sind versandbereit, die Rechnung entsteht aus deinen Stunden.",
  },
];

const faqs = [
  {
    q: "Wird mein Standort dauerhaft überwacht?",
    a: "Nein. Der Standort wird nur in dem Moment erfasst, in dem du ein- oder ausstempelst — als Nachweis, dass du am Einsatzort warst. Es gibt kein laufendes Tracking.",
  },
  {
    q: "Wie werden Pausen gezählt?",
    a: "Du stoppst die Pause in der laufenden Session per Tipp. Pausenzeiten werden automatisch von der Arbeitszeit abgezogen und im Bericht getrennt ausgewiesen — genauso wie Fahrzeiten.",
  },
  {
    q: "Kann ich meine Zeiten exportieren?",
    a: "Ja. Deine Zeiten lassen sich als PDF oder CSV exportieren — inklusive der Session-Story mit Fotos und Notizen. Aus freigegebenen Zeiten entsteht per Tipp die Rechnung.",
  },
  {
    q: "Wer sieht meine Zeiten?",
    a: "Nur du und der Admin deiner Firma. Auftraggeber (Clients) sehen ausschließlich ihre eigenen Objekte und deren Kontrollen — keine Zeiten und keine Team-Daten.",
  },
  {
    q: "Funktioniert Schifta auch ohne Internet?",
    a: "Ja. Stempel ohne Verbindung werden auf deinem Gerät gespeichert, offen als „offline erfasst“ markiert und automatisch synchronisiert, sobald du wieder Netz hast.",
  },
  {
    q: "Was kostet Schifta?",
    a: "Der Start ist kostenlos — direkt im Browser, ohne Kreditkarte und ohne Download. Preise für Team-Funktionen sind noch nicht festgelegt; wir zeigen keine Preise, die nicht gelten.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: BRAND.name,
  url: "https://abcde-festag.vercel.app/",
  description: BRAND.description,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  inLanguage: "de",
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      {/* Kopf */}
      <header className="sticky top-0 z-40 -mx-6 bg-paper/90 px-6 backdrop-blur-md lg:-mx-10 lg:px-10">
        <div className="flex items-center justify-between border-b border-divider py-4">
          <span className="flex items-center gap-2.5">
            <Logo size={30} animated={false} />
            <span className="text-[19px] font-bold tracking-tight">{BRAND.name}</span>
          </span>
          <nav className="hidden items-center gap-8 text-[15px] font-medium text-soft md:flex">
            <Link href="#funktionen" className="transition hover:text-ink">
              Funktionen
            </Link>
            <Link href="#ablauf" className="transition hover:text-ink">
              So funktioniert es
            </Link>
            <Link href="#berufe" className="transition hover:text-ink">
              Für jeden Beruf
            </Link>
            <Link href="#fragen" className="transition hover:text-ink">
              Fragen
            </Link>
          </nav>
          <span className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/login"
              className="whitespace-nowrap rounded-full px-2 py-2.5 text-sm font-semibold transition hover:bg-fill sm:px-4"
            >
              Anmelden
            </Link>
            <Link
              href="/register"
              className="whitespace-nowrap rounded-full bg-ink px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 sm:px-5"
            >
              Kostenlos starten
            </Link>
          </span>
        </div>
      </header>

      {/* Hero */}
      <section className="flex flex-col items-start pt-14 text-left sm:pt-20">
        <Logo size={84} animated={false} />
        <h1 className="mt-8 max-w-3xl text-[38px] font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
          <span className="block">Zeiterfassung</span>
          <span className="block">ohne</span>
          <span className="block">Zettelwirtschaft.</span>
        </h1>
        <p className="mt-6 max-w-xl text-[17px] leading-[1.55] text-soft">
          {BRAND.description}
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-start gap-3">
          <Link
            href="/register"
            className="rounded-full bg-ink px-9 py-4 text-base font-semibold text-white transition hover:bg-ink/70"
          >
            Kostenlos starten
          </Link>
          <Link
            href="#funktionen"
            className="rounded-full bg-fill px-9 py-4 text-base font-semibold transition hover:bg-line"
          >
            Funktionen ansehen
          </Link>
        </div>
        <p className="mt-5 text-[13px] font-medium text-faint">
          Kostenlos · Keine Kreditkarte · Direkt im Browser — ohne Download
        </p>
        <div className="mt-12 w-full max-w-5xl sm:mt-16">
          <AppPreview />
        </div>
      </section>

      {/* Berufe */}
      <section id="berufe" className="scroll-mt-28 py-16 sm:py-32">
        <h2 className="text-center text-4xl font-bold tracking-tight sm:text-5xl">
          Für jeden Beruf.
        </h2>
        <div className="mx-auto mt-12 flex max-w-3xl flex-wrap items-center justify-center gap-2.5">
          {professions.map((p) => (
            <span
              key={p}
              className="rounded-full bg-fill px-5 py-2.5 text-[15px] font-semibold text-ink"
            >
              {p}
            </span>
          ))}
        </div>
      </section>

      {/* Funktionen */}
      <section id="funktionen" className="scroll-mt-28 border-t border-divider py-16 sm:py-32">
        <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">Alles in einer App.</h2>
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <article key={f.title} className="rounded-card p-7 ring-1 ring-line">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-fill text-ink">
                {f.icon}
              </span>
              <h3 className="mt-6 text-section font-bold tracking-tight">{f.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-soft">{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Ablauf */}
      <section id="ablauf" className="scroll-mt-28 border-t border-divider py-16 sm:py-32">
        <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">So funktioniert es.</h2>
        <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {steps.map((s) => (
            <div key={s.nr} className="border-t-2 border-ink pt-6">
              <p className="text-[15px] font-bold tabular-nums text-faint">{s.nr}</p>
              <h3 className="mt-3 text-headline font-bold tracking-tight">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-soft">{s.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-16 flex flex-col items-center text-center">
          <Link
            href="/register"
            className="rounded-full bg-ink px-9 py-4 text-base font-semibold text-white transition hover:bg-ink/70"
          >
            Kostenlos starten
          </Link>
          <p className="mt-5 text-[13px] font-medium text-faint">
            Kostenlos · Keine Kreditkarte · Direkt im Browser — ohne Download
          </p>
        </div>
      </section>

      {/* Geräte & Status */}
      <section className="border-t border-divider py-16 sm:py-32">
        <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">Läuft auf jedem Gerät.</h2>
        <div className="mt-14 grid gap-4 md:grid-cols-3">
          <article className="rounded-card p-7 ring-1 ring-line">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-fill text-ink">
              <IconGlobe />
            </span>
            <h3 className="mt-6 text-section font-bold tracking-tight">Im Browser starten</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Schifta läuft als Web-App — sofort, ohne Download, auf Handy, Tablet und Computer.
            </p>
          </article>
          <article className="rounded-card p-7 ring-1 ring-line">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-fill text-ink">
              <IconPhone />
            </span>
            <h3 className="mt-6 text-section font-bold tracking-tight">Als App installieren</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Vom Browser auf den Startbildschirm legen — Schifta öffnet sich dann wie eine eigene App.
            </p>
          </article>
          <article className="rounded-card p-7 ring-1 ring-line">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-fill px-3 text-center text-[13px] font-bold leading-tight text-soft">
              Bald
            </span>
            <h3 className="mt-6 text-section font-bold tracking-tight">App Store & Google Play</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Die Store-Versionen folgen. Bis dahin ist die Web-App der schnellste Weg zu Schifta.
            </p>
          </article>
        </div>
      </section>

      {/* Fragen */}
      <section id="fragen" className="scroll-mt-28 border-t border-divider py-16 sm:py-32">
        <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">Fragen, kurz beantwortet.</h2>
        <div className="mt-14 grid gap-x-10 md:grid-cols-2">
          {faqs.map((f) => (
            <article key={f.q} className="border-t-2 border-ink py-7">
              <h3 className="text-section font-bold tracking-tight">{f.q}</h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-soft">{f.a}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Abschluss-CTA */}
      <section className="flex flex-col items-center border-t border-divider py-16 text-center sm:py-32">
        <Logo size={84} animated={false} />
        <h2 className="mt-10 max-w-2xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
          Deine Zeiten. Dein Nachweis.
        </h2>
        <Link
          href="/register"
          className="mt-12 rounded-full bg-ink px-9 py-4 text-base font-semibold text-white transition hover:bg-ink/70"
        >
          Kostenlos starten
        </Link>
        <p className="mt-5 text-[13px] font-medium text-faint">
          Kostenlos · Keine Kreditkarte · Direkt im Browser — ohne Download
        </p>
      </section>

      {/* Fuß */}
      <footer className="flex flex-col items-center justify-between gap-3 border-t border-divider py-8 text-[13px] text-faint sm:flex-row">
        <span className="flex items-center gap-2">
          <Logo size={18} animated={false} />
          <span className="font-semibold text-soft">{BRAND.name}</span>
        </span>
        <span>{BRAND.claim}</span>
        <span className="flex gap-5">
          <Link href="/login" className="transition hover:text-ink">
            Anmelden
          </Link>
          <Link href="/register" className="transition hover:text-ink">
            Registrieren
          </Link>
        </span>
      </footer>
    </main>
  );
}
