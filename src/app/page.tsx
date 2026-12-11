import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import Logo from "@/components/Logo";
import KiFigur from "@/components/KiFigur";
import HeroStory from "@/components/HeroStory";
import DemoPlay from "@/components/DemoPlay";
import VideoClips from "@/components/VideoClips";
import ZoomShot from "@/components/ZoomShot";
import TeamKugel from "@/components/TeamKugel";
import ConnectorsBand from "@/components/ConnectorsBand";
import ServiceSection from "@/components/ServiceSection";
import SectorSwitcher from "@/components/SectorSwitcher";
import BlogGrid from "@/components/BlogGrid";
import Reveal from "@/components/Reveal";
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
    tone: "bg-primary",
    alt: "Schifta Monats-Kalender mit Team-Planung",
    kicker: "Planen",
    title: "Pläne, die sich selbst schreiben.",
    text: "Putzpläne je Objekt, Einsätze fürs ganze Team — Änderungen sind sofort auf jedem Handy.",
    points: ["Putzpläne je Objekt", "Monats-Kalender fürs Team", "Abwesenheiten in der App"],
  },
  {
    img: "/screens/pause.png",
    tone: "bg-secondary-soft",
    alt: "Schifta Arbeitsuhr mit laufender Pause",
    kicker: "Erfassen",
    title: "Ein Tipp. Zeit läuft.",
    text: "Zeiten, Pausen und Fahrten per Tipp vor Ort — der Stundenzettel schreibt sich selbst.",
    points: ["Start mit Standort", "Pausen als eigene Zeile", "Stundenzettel automatisch"],
  },
  {
    img: "/screens/aufgaben.png",
    tone: "bg-primary-faint",
    alt: "Schifta Aufgaben-Ansicht mit Bereichs-Tags und Erklär-Text",
    kicker: "Aufgaben",
    title: "Jede Aufgabe erklärt sich selbst.",
    text: "Bereiche als Tags mit Icon, dazu ein kurzer Erklär-Text aus den echten Daten — niemand muss raten, was zu tun ist.",
    points: ["Bereiche als Tags mit Icon", "„So läuft diese Aufgabe“ inklusive", "Abhaken mit Fortschritt"],
  },
  {
    img: "/screens/chat.png",
    tone: "bg-ink",
    alt: "Schifta Team-Chat",
    kicker: "Zusammenarbeiten",
    title: "Alles im Team. Eine App.",
    text: "Nachrichten, Formulare und Material laufen dort, wo auch die Einsätze stehen.",
    points: ["Team-Chat in der App", "Formulare ausfüllen & ansehen", "Material bestellen"],
  },
  {
    img: "/screens/admin-heute.png",
    tone: "bg-secondary",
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
    title: "Schicht starten",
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
    a: "Zeiterfassung für jeden Beruf: Schicht per Tipp am Einsatzort starten — Zeit, Standort und Pausen sind erfasst. Dazu Kalender, Aufgaben, Rundgänge mit Foto-Bericht, Verträge und Rechnungen. Läuft als Web-App im Browser, ohne Download.",
  },
  {
    q: "Für wen ist Schifta?",
    a: "Für alle, die an wechselnden Orten arbeiten — Reinigung, Handwerk, Pflege, Bau, Gastronomie. Schwerpunkt Reinigung: Putzpläne je Objekt, Rundgänge mit Fotos, Kontrollen auch für Auftraggeber.",
  },
  {
    q: "Wird mein Standort dauerhaft überwacht?",
    a: "Nein. Der Standort wird nur in dem Moment erfasst, in dem du deine Schicht startest oder beendest — als Nachweis, dass du am Einsatzort warst. Es gibt kein laufendes Tracking.",
  },
  {
    q: "Wie werden Pausen gezählt?",
    a: "Du stoppst die Pause in der laufenden Session per Tipp. Pausenzeiten werden automatisch von der Arbeitszeit abgezogen und im Bericht getrennt ausgewiesen — genauso wie Fahrzeiten.",
  },
  {
    q: "Kann ich meine Zeiten exportieren?",
    a: "Ja — PDF oder CSV, inklusive Fotos und Notizen. Aus freigegebenen Zeiten entsteht per Tipp die Rechnung.",
  },
  {
    q: "Wer sieht meine Zeiten?",
    a: "Nur du und der Admin deiner Firma. Auftraggeber (Clients) sehen ausschließlich ihre eigenen Objekte und deren Kontrollen — keine Zeiten und keine Team-Daten.",
  },
  {
    q: "Funktioniert Schifta auch ohne Internet?",
    a: "Ja. Start ohne Verbindung werden auf deinem Gerät gespeichert, offen als „offline erfasst“ markiert und automatisch synchronisiert, sobald du wieder Netz hast.",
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
    <main className="w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      {/* Ankündigungs-Leiste (Linear-Muster): ehrliche Neuigkeit,
          rechts der Sprung zur Spiel-Sektion. */}
      <div className="border-b border-white/10 bg-ink text-paper">
        <div className="flex items-center justify-between gap-4 px-4 py-1.5 text-[13px] font-semibold sm:px-5 lg:px-6">
          <span className="truncate">Neu bei Schifta: Meilenstein-Strecke mit Coins, Pokalen &amp; Prämien</span>
          <a href="#spiel" className="shrink-0 whitespace-nowrap text-paper/85 transition hover:text-paper">
            Ansehen →
          </a>
        </div>
      </div>

      {/* Kopf — schlank, Inhalt an den Rändern, Menü zentriert
          (Stefan, 14:42 Uhr) */}
      <header className="sticky top-0 z-40 bg-ink/95 text-paper backdrop-blur-md">
        <div className="relative flex items-center justify-between px-4 py-2 sm:px-5 lg:px-6">
          <Link href="/" aria-label="Schifta — Startseite" className="shrink-0">
            <Logo size={30} animated={false} tone="light" className="tracking-[-0.03em]" />
          </Link>
          <nav className="font-serif-display absolute left-1/2 hidden -translate-x-1/2 items-center gap-9 text-[15.5px] font-medium tracking-[-0.01em] text-paper/70 lg:flex">
            <Link href="/funktionen" className="underline-offset-8 transition hover:text-paper hover:underline hover:decoration-paper/40 hover:decoration-2">Funktionen</Link>
            <Link href="#demo" className="underline-offset-8 transition hover:text-paper hover:underline hover:decoration-paper/40 hover:decoration-2">Demo</Link>
            <Link href="/reinigung" className="underline-offset-8 transition hover:text-paper hover:underline hover:decoration-paper/40 hover:decoration-2">Reinigung</Link>
            <Link href="/vergleich" className="underline-offset-8 transition hover:text-paper hover:underline hover:decoration-paper/40 hover:decoration-2">Vergleich</Link>
            <Link href="#fragen" className="underline-offset-8 transition hover:text-paper hover:underline hover:decoration-paper/40 hover:decoration-2">Fragen</Link>
          </nav>
          <span className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link
              href="/login"
              className="whitespace-nowrap rounded-full px-4 py-[7px] text-[13.5px] font-semibold text-paper/85 ring-1 ring-white/25 transition hover:bg-white/10 hover:text-paper hover:ring-white/45"
            >
              Anmelden
            </Link>
            <Link
              href="/register"
              className="flex items-center gap-2 whitespace-nowrap rounded-full bg-primary px-4 py-[7px] text-[13.5px] font-semibold text-white shadow-[0_2px_14px_rgba(37,69,211,0.4)] transition hover:bg-primary/85"
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <circle cx="13.5" cy="6.4" r="3.1" />
                <path d="M13.5 10.6c-3.4 0-6.1 2-6.1 4.9 0 .9.7 1.6 1.6 1.6h9c.9 0 1.6-.7 1.6-1.6 0-2.9-2.7-4.9-6.1-4.9Z" />
                <path d="M2.2 9.2h3.4M1.2 13h4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" fill="none" />
              </svg>
              Kostenlos starten
            </Link>
          </span>
        </div>
      </header>

      {/* Hero-Bühne + Scroll-Story (Linear-Gerüst): eingerahmte Bühne,
          die beim Scrollen auf volle Breite wächst. */}
      <div className="bg-ink px-2.5 pb-2.5 sm:px-5 sm:pb-5">
        <HeroStory />
      </div>

      {/* Zweiter Abschnitt im selben Dunkel: Die Hero-Bühne endet in
          Stufe 4 (dunkel) und geht nahtlos in die Demo über — keine
          Kante, keine Ecke (Stefan, 14:56 Uhr). */}
      <div className="bg-ink text-paper">
        <div className="mx-auto w-full max-w-6xl px-6 lg:px-10">
      {/* Team-Kugel: Menschen statt Stock-Icons (Symbolbilder,
          Unsplash — Nachweis in /kugel/CREDITS.md) */}
      <section className="py-16 sm:py-24">
        <h2 className="max-w-2xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
          Gebaut für Teams, die draußen arbeiten.
        </h2>
        <p className="mt-4 max-w-xl text-[16px] leading-[1.55] text-soft">
          Reinigung, Handwerk, Pflege, Bau — Schifta läuft dort, wo die Arbeit passiert:
          auf dem Handy, nicht am Schreibtisch.
        </p>
        <div className="mt-10">
          <TeamKugel />
        </div>
        <p className="mt-4 text-center text-[12.5px] font-medium text-faint">
          Symbolbilder (Unsplash) — die Menschen stehen für die Berufe, nicht für Kunden.
        </p>
      </section>

          <DemoPlay />
        </div>
      </div>

      <div className="mx-auto w-full max-w-6xl px-6 lg:px-10">
      {/* Funktions-Blöcke im Wechsel — das Struktur-Prinzip des Vorbilds */}
      <section id="funktionen" className="scroll-mt-28 border-t border-divider py-16 sm:py-24">
        <h2 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
          Alles, was dein Betrieb braucht. In einer App.
        </h2>
        <div className="mt-16 flex flex-col gap-8 sm:gap-10">
          {blocks.map((b, i) => (
            <Reveal key={b.kicker}>
              <article className="grid overflow-hidden rounded-[32px] ring-1 ring-line md:grid-cols-2">
                <div
                  className={`flex items-end justify-center overflow-hidden px-8 pt-10 ${b.tone} ${
                    i % 2 ? "md:order-2" : ""
                  }`}
                >
                  <div className="w-full max-w-[230px] translate-y-8 transition duration-500 hover:translate-y-5 sm:max-w-[250px]">
                    <ZoomShot src={b.img} alt={b.alt} />
                  </div>
                </div>
                <div className="flex flex-col justify-center p-8 sm:p-12">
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
                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <Link
                      href="/funktionen"
                      className="rounded-full bg-ink px-6 py-3 text-[14.5px] font-semibold text-paper transition hover:bg-ink/85"
                    >
                      Mehr dazu
                    </Link>
                    <Link
                      href="/register"
                      className="rounded-full px-6 py-3 text-[14.5px] font-semibold text-primary ring-1 ring-primary/35 transition hover:bg-primary-faint"
                    >
                      Kostenlos starten
                    </Link>
                  </div>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <VideoClips />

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

      {/* Spiel-System (Gamification): Coins, Pokale, Prämien —
          Motivation, die man sieht. */}
      <section id="spiel" className="scroll-mt-28 py-16 sm:py-24">
        <p className="text-[13px] font-bold uppercase tracking-wide text-secondary">Neu: Fortschritt</p>
        <h2 className="mt-3 max-w-2xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
          Motivation, die man sieht.
        </h2>
        <p className="mt-4 max-w-xl text-[16px] leading-[1.55] text-soft">
          Gute Arbeit sammelt Coins — für pünktliche Schichten, erledigte Aufgaben und
          dokumentierte Rundgänge. Dazu Pokale, Level und echte Prämien von deiner Firma.
        </p>
        <div className="mt-12 grid items-start gap-10 md:grid-cols-2">
          <div className="mx-auto w-full max-w-[300px]">
            <ZoomShot src="/screens/fortschritt.png" alt="Schifta Fortschritt: Level, Coins, Pokale und Prämien" />
          </div>
          <div className="flex flex-col gap-4">
            {[
              { t: "Coins für echte Leistung", d: "Jede Buchung steht im Coin-Konto — nachvollziehbar, serverseitig geprüft, kein Fake-Zähler." },
              { t: "Pokale & Level", d: "Erste Schicht, 10 Schichten, starke Woche: Meilensteine auf einer sichtbaren Strecke." },
              { t: "Prämien von der Firma", d: "Gutschein, Extra-Pause, Bonus — die Firma legt sie an, du löst ein, der Admin bestätigt." },
              { t: "Rangliste nur, wenn die Firma will", d: "Standardmäßig aus. Positiv statt bloßstellend." },
            ].map((c) => (
              <article key={c.t} className="rounded-card p-6 ring-1 ring-line">
                <h3 className="text-section font-bold tracking-tight">{c.t}</h3>
                <p className="mt-1.5 text-[15px] leading-[1.55] text-soft">{c.d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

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
          <span className="flex items-center gap-5">
            <Image
              src="/photos/team-einsatz-fenster.jpg"
              alt="Reinigungskraft bei der Fensterreinigung"
              width={160}
              height={160}
              className="hidden h-24 w-24 shrink-0 rounded-2xl object-cover sm:block"
            />
            <span>
            <span className="block text-headline font-bold tracking-tight">
              Reinigung — unser Schwerpunkt
            </span>
            <span className="mt-1 block max-w-lg text-[15px] leading-[1.55] text-soft">
              Putzpläne je Objekt, Rundgänge mit Foto-Bericht, Kontrollen durch deine
              Auftraggeber.
            </span>
            </span>
          </span>
          <span className="shrink-0 text-[15px] font-semibold text-primary">
            Schifta für Reinigung →
          </span>
        </Link>
        <div className="mt-12">
          <SectorSwitcher />
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-2.5">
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

      {/* Wissen & Anleitungen — Karten-Raster wie Claudes
          Ressourcen-Bereich (Stefan, 15:09 Uhr) */}
      <section className="border-t border-divider py-16 sm:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">Wissen &amp; Anleitungen.</h2>
          <Link href="/blog" className="text-[15px] font-semibold text-primary transition hover:text-primary/75">
            Alle Beiträge →
          </Link>
        </div>
        <div className="mt-12">
          <BlogGrid />
        </div>
      </section>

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
      </div>
    </main>
    <SiteChat />
    </div>
  );
}
