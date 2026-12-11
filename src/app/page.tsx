import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import Logo from "@/components/Logo";
import KiFigur from "@/components/KiFigur";
import SiteHeroSpot from "@/components/SiteHeroSpot";
import AppShowcase from "@/components/AppShowcase";
import ConnectorsBand from "@/components/ConnectorsBand";
import ServiceSection from "@/components/ServiceSection";
import PriceBand from "@/components/PriceBand";
import InstallButton from "@/components/InstallButton";
import SiteChat from "@/components/SiteChat";
import { PhoneShot, SiteFooter, siteScopeClass } from "@/components/SiteChrome";
import { IconGlobe, IconPhone } from "@/components/WebIcons";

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

/**
 * Funktions-Blöcke im Pland-Rhythmus (Bündel 9, Erweiterung): je Block
 * ein echter App-Screen, EIN Satz, drei kurze Häkchen-Punkte, ein
 * „Mehr dazu"-Link. Aber besser als das Vorbild: echte Screens statt
 * gestellter Fotos, ein Bruchteil des Texts, unser Farb-System.
 * Nur Live-Funktionen (Bündel 2/3) — nichts aus 7/8 hier.
 */
const blocks = [
  {
    img: "/screens/kalender.png",
    alt: "Schifta Monats-Kalender mit Team-Planung",
    kicker: "Planen",
    title: "Pläne, die sich selbst schreiben.",
    text: "Putzpläne je Objekt, Einsätze fürs ganze Team — Änderungen sind sofort auf jedem Handy.",
    points: ["Putzpläne je Objekt", "Monats-Kalender fürs Team", "Abwesenheiten in der App"],
  },
  {
    img: "/screens/pause.png",
    alt: "Schifta Stempeluhr mit laufender Pause",
    kicker: "Erfassen",
    title: "Ein Tipp. Zeit läuft.",
    text: "Zeiten, Pausen und Fahrten per Tipp vor Ort — der Stundenzettel schreibt sich selbst.",
    points: ["Stempeln mit Standort", "Pausen als eigene Zeile", "Stundenzettel automatisch"],
  },
  {
    img: "/screens/chat.png",
    alt: "Schifta Team-Chat",
    kicker: "Zusammenarbeiten",
    title: "Alles im Team. Eine App.",
    text: "Nachrichten, Formulare und Material laufen dort, wo auch die Einsätze stehen.",
    points: ["Team-Chat in der App", "Formulare ausfüllen & ansehen", "Material bestellen"],
  },
  {
    img: "/screens/admin-heute.png",
    alt: "Schifta Betreiber-Heute-Ansicht",
    kicker: "Nachweisen & abrechnen",
    title: "Qualität, die der Kunde sieht.",
    text: "Foto-Berichte aus jedem Rundgang, Kontrollen durch deine Auftraggeber, Rechnung per Tipp.",
    points: ["Rundgang mit Foto-Bericht", "Auftraggeber kontrollieren mit", "Rechnung aus den Zeiten"],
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
    q: "Was ist Schifta?",
    a: "Schifta ist eine Zeiterfassungs-App für jeden Beruf: Einstempeln mit einem Tipp am Einsatzort — Zeit und Standort werden erfasst, Pausen inklusive. Dazu kommen Kalender und Schichtplanung, Aufgaben, Rundgang-Dokumentation mit Foto und KI-Bericht, Verträge und Rechnungen. Schifta läuft als Web-App direkt im Browser — ohne Download, auf Handy, Tablet und Computer.",
  },
  {
    q: "Für wen ist Schifta?",
    a: "Für alle, die unterwegs oder an wechselnden Einsatzorten arbeiten — zum Beispiel Reinigung, Handwerk, Pflege, Bau und Gastronomie. Besonders stark ist Schifta auf Reinigung zugeschnitten: mit Putzplänen je Objekt, Rundgang-Dokumentation mit Fotos und Kontrollen, die auch Auftraggeber je Objekt einsehen können.",
  },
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

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

/**
 * Sichtbarkeits-Prinzip (Bündel 4): Organization + WebSite +
 * SoftwareApplication als ein verknüpfter Graph. Nur Fakten, die die
 * Seite selbst hergibt — keine Preise (Team-Preise sind laut FAQ noch
 * nicht festgelegt), keine Bewertungen, keine Kundenzahlen.
 */
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icons/icon-512.png`,
      description: BRAND.description,
      founder: { "@type": "Person", name: "Stefan Dirnberger" },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      inLanguage: "de",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#app`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      description: BRAND.description,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      inLanguage: "de",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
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

function CheckPoint({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 text-[15px] font-medium">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-white">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 12.5l5 5L20 6.5" />
        </svg>
      </span>
      {children}
    </li>
  );
}

export default function Home() {
  return (
    <div className={siteScopeClass}>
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
            <Link href="/funktionen" className="transition hover:text-ink">
              Funktionen
            </Link>
            <Link href="/reinigung" className="transition hover:text-ink">
              Reinigung
            </Link>
            <Link href="/vergleich" className="transition hover:text-ink">
              Vergleich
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
              className="whitespace-nowrap rounded-full bg-primary px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/85 sm:px-5"
            >
              Kostenlos starten
            </Link>
          </span>
        </div>
      </header>

      {/* Hero — ein Satz, eine Aktion, echte Screens (statt Demo-Logik des Vorbilds) */}
      <section className="flex flex-col items-start pt-14 text-left sm:pt-20">
        <SiteHeroSpot />
        <h1 className="mt-8 max-w-4xl text-[42px] font-bold leading-[1.02] tracking-tight sm:text-7xl lg:text-8xl">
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
            className="rounded-full bg-primary px-9 py-4 text-base font-semibold text-white transition hover:bg-primary/85"
          >
            Kostenlos starten
          </Link>
          <Link
            href="/funktionen"
            className="rounded-full bg-fill px-9 py-4 text-base font-semibold transition hover:bg-line"
          >
            Funktionen ansehen
          </Link>
          {/* Installation wie bei Festag: nativer Dialog (Chromium),
              Anleitung im Sheet (iOS/Android/macOS) oder Web-App —
              die Weiche sitzt in lib/install.ts. */}
          <InstallButton variant="website" />
        </div>
        <p className="mt-5 text-[13px] font-medium text-faint">
          Kostenlos · Keine Kreditkarte · Keine Demo — direkt loslegen
        </p>

        {/* App-Präsentation im Praxio-Muster (Stefan, 11.12.2026):
            Browser-Mock + Portal-Karte + Handy-Mock als ein
            geschichtetes Produkt-Bild (Komponente AppShowcase) —
            ersetzt die frühere Zwei-Handy-Bühne. Die finalen
            Bündel-11-Screens werden in public/screens/ ausgetauscht. */}
        <div className="mt-12 w-full sm:mt-16">
          <AppShowcase />
        </div>
      </section>

      {/* Funktions-Blöcke im Wechsel — das Struktur-Prinzip des Vorbilds */}
      <section id="funktionen" className="scroll-mt-28 border-t border-divider py-16 sm:py-24">
        <h2 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
          Alles, was dein Betrieb braucht. In einer App.
        </h2>
        <div className="mt-16 flex flex-col gap-20 sm:gap-28">
          {blocks.map((b, i) => (
            <article
              key={b.kicker}
              className={`grid items-center gap-10 md:grid-cols-2 ${i % 2 ? "md:[&>*:first-child]:order-2" : ""}`}
            >
              <div className="mx-auto w-full max-w-[300px]">
                <PhoneShot src={b.img} alt={b.alt} />
              </div>
              <div>
                <p className="text-[13px] font-bold uppercase tracking-wide text-primary">
                  {b.kicker}
                </p>
                <h3 className="mt-3 text-3xl font-bold leading-[1.08] tracking-tight sm:text-4xl">
                  {b.title}
                </h3>
                <p className="mt-3 max-w-md text-[16px] leading-[1.55] text-soft">{b.text}</p>
                <ul className="mt-6 flex flex-col gap-3">
                  {b.points.map((p) => (
                    <CheckPoint key={p}>{p}</CheckPoint>
                  ))}
                </ul>
                <Link
                  href="/funktionen"
                  className="mt-7 inline-block text-[15px] font-semibold text-primary transition hover:text-primary/75"
                >
                  Mehr dazu →
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* KI — unser Gegenstück zur Assistentin des Vorbilds, ehrlich beschrieben */}
      <section className="rounded-card bg-secondary-soft p-8 sm:p-12">
        <div className="flex items-start justify-between gap-6">
          <p className="inline-flex rounded-full bg-paper px-3 py-1 text-[12px] font-bold text-secondary">
            KI-Eingabefeld
          </p>
          {/* Maskottchen (11.12.2026): Die KI-Figur stellt sich im KI-Band vor —
              das Gesicht der App-KI (Bündel 12) und der Konnektoren (Bündel 13). */}
          <KiFigur variante="blau" zustand="ruhig" className="-mt-2 h-20 w-20 shrink-0 sm:h-24 sm:w-24" />
        </div>
        <h2 className="mt-5 max-w-xl text-3xl font-bold leading-[1.08] tracking-tight sm:text-4xl">
          Einfach hinschreiben.
        </h2>
        <p className="mt-3 max-w-xl text-[15px] leading-[1.55] text-soft">
          „Anna arbeitet morgen von 8 bis 16 Uhr." — Schifta macht daraus Einsätze und Aufgaben
          und legt sie dir zur Bestätigung vor. Kein Menü, kein Formular.
        </p>
        <Link
          href="/funktionen"
          className="mt-7 inline-block rounded-full bg-secondary px-7 py-3.5 text-[15px] font-semibold text-white transition hover:bg-secondary/85"
        >
          So arbeitet die KI →
        </Link>
      </section>

      {/* KI-Konnektoren — eigene KI verbinden (Bündel 13, 11.12.2026) */}
      <ConnectorsBand />

      {/* Foto-Band — echte Fotografie, großzügig wie im Myulo-Auftritt
          (Pexels, Tima Miroshnichenko — Nachweis in BUENDEL-9-WEBSITE.md) */}
      <figure className="overflow-hidden rounded-card">
        <Image
          src="/photos/reinigung-einsatz.jpg"
          alt="Reinigungskraft bei der Glasreinigung in einem hellen Gebäude"
          width={1600}
          height={900}
          className="aspect-[16/10] w-full object-cover sm:aspect-[21/9]"
        />
      </figure>

      {/* Branchen — Reinigung als Schwerpunkt-Karte, Rest als Chips */}
      <section id="berufe" className="scroll-mt-28 py-16 sm:py-24">
        <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">Für jeden Beruf gemacht.</h2>
        <Link
          href="/reinigung"
          className="mt-12 flex flex-col gap-3 rounded-card bg-primary-faint p-8 transition hover:bg-primary-soft sm:flex-row sm:items-center sm:justify-between"
        >
          <span>
            <span className="block text-headline font-bold tracking-tight">
              Reinigung — unser Schwerpunkt
            </span>
            <span className="mt-1 block max-w-lg text-[15px] leading-[1.55] text-soft">
              Putzpläne je Objekt, Rundgänge mit Foto-Bericht, Kontrollen durch deine
              Auftraggeber.
            </span>
          </span>
          <span className="shrink-0 text-[15px] font-semibold text-primary">
            Schifta für Reinigung →
          </span>
        </Link>
        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          {professions
            .filter((p) => p !== "Reinigung")
            .map((p) => (
              <span
                key={p}
                className="rounded-full bg-fill px-5 py-2.5 text-[15px] font-semibold text-ink"
              >
                {p}
              </span>
            ))}
        </div>
      </section>

      {/* Ablauf */}
      <section id="ablauf" className="scroll-mt-28 border-t border-divider py-16 sm:py-24">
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
      </section>

      {/* Service & Vertrauen — KI-Gesicht + Deutschland (11.12.2026).
          Die Prüfsicherheits-Karte verlinkt auf #vertrauen: das
          Garantie-Band direkt darunter trägt die Anker-ID. */}
      <ServiceSection />

      {/* Vertrauen — Garantie-Wortlaut von Bündel 13, wörtlich. Das
          Band ist das Ziel der ServiceSection-Karte „Prüfsicherheit". */}
      <section id="vertrauen" className="scroll-mt-28 rounded-card bg-ink p-8 text-paper sm:p-12">
        <p className="max-w-3xl text-2xl font-bold leading-[1.2] tracking-tight sm:text-4xl">
          Unsere Garantie: Dein Arbeitsprotokoll ist fälschungssicher — jede nachträgliche
          Änderung bleibt für immer sichtbar.
        </p>
        <p className="mt-5 max-w-2xl text-[15px] leading-[1.55] text-paper/70">
          Jeder Eintrag im Protokoll trägt eine Prüfsumme, die sich aus dem vorherigen Eintrag
          ableitet — die Kette ist lückenlos prüfbar. Das Schild „Fälschungssicher protokolliert"
          steht im Protokoll deiner App und auf jedem Bericht, den deine Kunden bekommen.
        </p>
        <Link
          href="/sicherheit"
          className="mt-7 inline-block rounded-full bg-paper px-7 py-3.5 text-[15px] font-semibold text-ink transition hover:bg-paper/85"
        >
          So sichern wir das →
        </Link>
      </section>

      {/* Start-Logik — unser Gegenstück zur Demo-/Preis-Logik des Vorbilds */}
      <section className="border-t border-divider py-16 sm:py-24">
        <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Loslegen statt Demo buchen.
        </h2>
        <p className="mt-4 max-w-xl text-[16px] leading-[1.55] text-soft">
          Kein Verkaufsgespräch, keine Wartezeit: Schifta startet kostenlos im Browser.
        </p>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          <article className="rounded-card p-7 ring-1 ring-line">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-fill text-ink">
              <IconGlobe />
            </span>
            <h3 className="mt-6 text-section font-bold tracking-tight">Im Browser starten</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Sofort, ohne Download — auf Handy, Tablet und Computer.
            </p>
          </article>
          <article className="rounded-card p-7 ring-1 ring-line">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-faint text-primary">
              <IconPhone />
            </span>
            <h3 className="mt-6 text-section font-bold tracking-tight">Als App installieren</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Vom Browser auf den Startbildschirm — öffnet sich wie eine eigene App.
            </p>
            <InstallButton variant="card" className="mt-6" />
          </article>
          <article className="rounded-card p-7 ring-1 ring-line">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary-soft px-3 text-center text-[13px] font-bold leading-tight text-secondary">
              Bald
            </span>
            <h3 className="mt-6 text-section font-bold tracking-tight">App Store & Google Play</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Die nativen Apps für iOS und Android sind in Vorbereitung. Bis dahin ist die Web-App
              der schnellste Weg.
            </p>
          </article>
        </div>
        <div className="mt-12 flex flex-col items-center text-center">
          <Link
            href="/register"
            className="rounded-full bg-primary px-9 py-4 text-base font-semibold text-white transition hover:bg-primary/85"
          >
            Kostenlos starten
          </Link>
          <p className="mt-5 text-[13px] font-medium text-faint">
            Kostenlos · Keine Kreditkarte · Direkt im Browser — ohne Download
          </p>
        </div>
      </section>

      {/* Preis & Vergleich — nur belegte Fakten (11.12.2026) */}
      <PriceBand />

      {/* Fragen */}
      <section id="fragen" className="scroll-mt-28 border-t border-divider py-16 sm:py-24">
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
      <section className="flex flex-col items-center border-t border-divider py-16 text-center sm:py-24">
        <Logo size={84} animated={false} variant="strong" />
        <h2 className="mt-10 max-w-2xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
          Deine Zeiten. Dein Nachweis.
        </h2>
        <Link
          href="/register"
          className="mt-12 rounded-full bg-primary px-9 py-4 text-base font-semibold text-white transition hover:bg-primary/85"
        >
          Kostenlos starten
        </Link>
        <p className="mt-5 text-[13px] font-medium text-faint">
          Kostenlos · Keine Kreditkarte · Direkt im Browser — ohne Download
        </p>
      </section>

      {/* Fuß */}
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
