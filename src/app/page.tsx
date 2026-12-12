import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import KiFigur from "@/components/KiFigur";
import HeroStory, { HeroGrow } from "@/components/HeroStory";
import SiteNav from "@/components/SiteNav";
import DemoPlay from "@/components/DemoPlay";
import ZoomShot from "@/components/ZoomShot";
import TeamKugel from "@/components/TeamKugel";
import ConnectorsBand from "@/components/ConnectorsBand";
import FinaleBand from "@/components/FinaleBand";
import ServiceSection from "@/components/ServiceSection";
import SectorSwitcher from "@/components/SectorSwitcher";
import BlogGrid from "@/components/BlogGrid";
import Reveal from "@/components/Reveal";
import PriceBand from "@/components/PriceBand";
import InstallButton from "@/components/InstallButton";
import SiteChat from "@/components/SiteChat";
import { PhoneShot, SiteFooter, siteScopeClass } from "@/components/SiteChrome";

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
    tone: "bg-field",
    alt: "Schifta Monats-Kalender mit Team-Planung",
    kicker: "Planen",
    title: "Pläne, die sich selbst schreiben.",
    text: "Putzpläne je Objekt. Änderungen sofort auf jedem Handy.",
    points: ["Putzpläne je Objekt", "Monats-Kalender fürs Team", "Abwesenheiten in der App"],
  },
  {
    img: "/screens/pause.png",
    tone: "bg-secondary-soft",
    alt: "Schifta Arbeitsuhr mit laufender Pause",
    kicker: "Erfassen",
    title: "Ein Tipp. Zeit läuft.",
    text: "Zeiten, Pausen, Fahrten per Tipp — Stundenzettel von selbst.",
    points: ["Start mit Standort", "Pausen als eigene Zeile", "Stundenzettel automatisch"],
  },
  {
    img: "/screens/aufgaben.png",
    tone: "bg-primary-faint",
    alt: "Schifta Aufgaben-Ansicht mit Bereichs-Tags und Erklär-Text",
    kicker: "Aufgaben",
    title: "Jede Aufgabe erklärt sich selbst.",
    text: "Bereiche als Tags. Niemand muss raten.",
    points: ["Bereiche als Tags mit Icon", "„So läuft diese Aufgabe“ inklusive", "Abhaken mit Fortschritt"],
  },
  {
    img: "/screens/chat.png",
    tone: "bg-inkfix",
    alt: "Schifta Team-Chat",
    kicker: "Zusammenarbeiten",
    title: "Alles im Team. Eine App.",
    text: "Nachrichten, Formulare, Material — am selben Ort.",
    points: ["Team-Chat in der App", "Formulare ausfüllen & ansehen", "Material bestellen"],
  },
  {
    img: "/screens/admin-heute.png",
    tone: "bg-field",
    alt: "Schifta Betreiber-Heute-Ansicht",
    kicker: "Nachweisen & abrechnen",
    title: "Qualität, die der Kunde sieht.",
    text: "Foto-Berichte, Kontrollen, Rechnung per Tipp.",
    points: ["Rundgang mit Foto-Bericht", "Auftraggeber kontrollieren mit", "Rechnung aus den Zeiten"],
  },
];

const steps = [
  {
    nr: "1",
    title: "Schicht starten",
    text: "Ein Tipp am Einsatzort: Zeit + Standort erfasst.",
  },
  {
    nr: "2",
    title: "Arbeiten",
    text: "Pausen, Momente, Aufgaben — in der Session.",
  },
  {
    nr: "3",
    title: "Fertig",
    text: "Dokumentiert. Versandbereit. Rechnung aus den Stunden.",
  },
];

const faqs = [
  {
    q: "Was ist Schifta?",
    a: "Zeiterfassung für jeden Beruf: Schicht per Tipp starten — Zeit, Standort und Pausen sind erfasst. Dazu Kalender, Aufgaben, Rundgänge, Verträge und Rechnungen. Läuft im Browser, ohne Download.",
  },
  {
    q: "Für wen ist Schifta?",
    a: "Für alle, die an wechselnden Orten arbeiten — Reinigung, Handwerk, Pflege, Bau, Gastronomie. Schwerpunkt Reinigung.",
  },
  {
    q: "Wird mein Standort dauerhaft überwacht?",
    a: "Nein. Der Standort wird nur beim Starten und Beenden erfasst — kein laufendes Tracking.",
  },
  {
    q: "Wie werden Pausen gezählt?",
    a: "Per Tipp in der laufenden Schicht. Pausen und Fahrzeiten werden automatisch abgezogen und getrennt ausgewiesen.",
  },
  {
    q: "Kann ich meine Zeiten exportieren?",
    a: "Ja — PDF oder CSV. Aus freigegebenen Zeiten entsteht per Tipp die Rechnung.",
  },
  {
    q: "Wer sieht meine Zeiten?",
    a: "Nur du und der Admin deiner Firma. Auftraggeber sehen nur ihre eigenen Objekte.",
  },
  {
    q: "Funktioniert Schifta auch ohne Internet?",
    a: "Ja. Starts ohne Netz werden auf dem Gerät gespeichert und automatisch synchronisiert.",
  },
  {
    q: "Was kostet Schifta?",
    a: "Der Start ist kostenlos — im Browser, ohne Kreditkarte. Team-Preise folgen; wir zeigen keine Preise, die nicht gelten.",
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
    <li className="flex items-center gap-3 text-[17px] font-medium">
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

      {/* Kopf wie forma.si.de (Stefan, 18:36–18:37 Uhr): Info-Leiste
          (nur Startseite, in beiden Modi weiß) + Kopfzeile in VOLLER
          Breite ganz oben — nicht floating; beim Scrollen bleibt sie
          oben stehen und der Hero-Container rollt darunter weg.
          Rechts: „Anfragen"-Pille + Menü-Knopf; eingeloggt das runde
          Profilbild. */}
      <SiteNav infoBar />

      {/* Erster Container: startet eingerückt, wird beim Scrollen
          ganz breit und geht in den Seiten-Grund über (HeroGrow).
          Darunter keine Container mehr. */}
      <HeroGrow>
        <HeroStory />
      </HeroGrow>

      {/* Zweiter Abschnitt OHNE eigene Fläche (Stefan, 12.12.2026,
          14:30 Uhr): Team-Kugel + spielbare Demo laufen auf dem
          reinen Seiten-Grund (warmes Creme) wie alle folgenden
          Abschnitte — kein abgesetzter Block, keine Tönung. */}
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      {/* Team-Kugel: Menschen statt Stock-Icons (Symbolbilder,
          Unsplash — Nachweis in /kugel/CREDITS.md) */}
      <section className="pt-16 sm:pt-24">
        <h2 className="max-w-3xl text-4xl font-bold leading-[1.0] tracking-tight sm:text-6xl">
          Gebaut für Teams, die draußen arbeiten.
        </h2>
        <p className="mt-5 max-w-xl text-[17px] leading-[1.5] text-soft">
          Reinigung, Handwerk, Pflege, Bau — geplant, erfasst und abgerechnet in einer App.
        </p>
        <div className="mt-12 sm:mt-16">
          <TeamKugel />
        </div>
      </section>

        <DemoPlay />
      </div>

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      {/* Funktions-Blöcke im Wechsel — das Struktur-Prinzip des Vorbilds */}
      <section id="funktionen" className="scroll-mt-28 py-12 sm:py-24">
        <h2 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
          Alles in einer App.
        </h2>
        <div className="mt-16 flex flex-col gap-8 sm:gap-10">
          {blocks.map((b, i) => (
            <Reveal key={b.kicker}>
              <article className="grid overflow-hidden md:grid-cols-2">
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
                  <h3 className="text-3xl font-bold leading-[1.08] tracking-tight sm:text-4xl">
                    {b.title}
                  </h3>
                  <p className="mt-3 max-w-md text-[17px] leading-[1.5] text-soft">{b.text}</p>
                  <ul className="mt-6 flex flex-col gap-3">
                    {b.points.map((p) => (
                      <CheckPoint key={p}>{p}</CheckPoint>
                    ))}
                  </ul>
                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <Link
                      href="/funktionen"
                      className="rounded-full bg-inkfix px-4 py-2 text-[14.5px] font-semibold text-paperfix transition hover:bg-inkfix/85"
                    >
                      Mehr dazu
                    </Link>
                    <Link
                      href="/register"
                      className="rounded-full px-4 py-2 text-[14.5px] font-semibold text-primary ring-1 ring-primary/35 transition hover:bg-primary-faint"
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

      {/* KI — unser Gegenstück zur Assistentin des Vorbilds, ehrlich beschrieben */}
      <section className="rounded-card bg-field p-8 text-inkfix sm:p-12">
        <div className="flex items-start justify-between gap-6">
          {/* Maskottchen (11.12.2026): Die KI-Figur stellt sich im KI-Band vor —
              das Gesicht der App-KI (Bündel 12) und der Konnektoren (Bündel 13). */}
          <KiFigur variante="blau" zustand="ruhig" className="-mt-2 h-20 w-20 shrink-0 sm:h-24 sm:w-24" />
        </div>
        <h2 className="mt-5 max-w-xl text-3xl font-bold leading-[1.08] tracking-tight sm:text-4xl">
          Einfach hinschreiben.
        </h2>
        <p className="mt-3 max-w-xl text-[17px] leading-[1.5] text-inkfix/75">
          „Anna arbeitet morgen von 8 bis 16 Uhr." — Schifta macht daraus Einsätze und Aufgaben. Kein Menü, kein Formular.
        </p>
        <Link
          href="/funktionen"
          className="mt-7 inline-block rounded-full bg-inkfix px-5 py-2.5 text-[15px] font-semibold text-paperfix transition hover:bg-inkfix/85"
        >
          So arbeitet die KI →
        </Link>
      </section>

      {/* KI-Konnektoren — eigene KI verbinden (Bündel 13, 11.12.2026) */}
      <ConnectorsBand />

      {/* Spiel-System (Gamification): Coins, Pokale, Prämien —
          Motivation, die man sieht. */}
      <section id="spiel" className="scroll-mt-28 py-16 sm:py-24">
        <h2 className="max-w-2xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
          Motivation, die man sieht.
        </h2>
        <p className="mt-4 max-w-xl text-[17px] leading-[1.5] text-soft">
          Coins für gute Arbeit — dazu Pokale, Level und echte Prämien.
        </p>
        <div className="mt-12 grid items-start gap-10 md:grid-cols-2">
          <div className="mx-auto w-full max-w-[300px]">
            <ZoomShot src="/screens/fortschritt.png" alt="Schifta Fortschritt: Level, Coins, Pokale und Prämien" />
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
            <span className="mt-1 block max-w-lg text-[17px] leading-[1.5] text-soft">
              Putzpläne je Objekt, Rundgänge mit Foto-Bericht.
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
      <section id="ablauf" className="scroll-mt-28 py-16 sm:py-24">
        <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">So funktioniert es.</h2>
        <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {steps.map((s) => (
            <div key={s.nr}>
              <p className="text-[15px] font-bold tabular-nums text-faint">{s.nr}</p>
              <h3 className="mt-3 text-headline font-bold tracking-tight">{s.title}</h3>
              <p className="mt-2 text-[17px] leading-[1.5] text-soft">{s.text}</p>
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
      <section id="vertrauen" className="scroll-mt-28 rounded-card bg-inkfix p-8 text-paperfix sm:p-12">
        <p className="max-w-3xl text-2xl font-bold leading-[1.2] tracking-tight sm:text-4xl">
          Unsere Garantie: Dein Arbeitsprotokoll ist fälschungssicher — jede nachträgliche
          Änderung bleibt für immer sichtbar.
        </p>
        <p className="mt-5 max-w-2xl text-[17px] leading-[1.5] text-paperfix/70">
          Jeder Eintrag trägt eine Prüfsumme — die Kette ist lückenlos prüfbar, auf jedem Bericht sichtbar.
        </p>
        <Link
          href="/sicherheit"
          className="mt-7 inline-block rounded-full bg-paper px-5 py-2.5 text-[15px] font-semibold text-ink transition hover:bg-paper/85"
        >
          So sichern wir das →
        </Link>
      </section>

      {/* Start: eine Zeile, ein Knopf (Apple-Massstab, 22:17 Uhr) */}
      <section className="py-12 sm:py-24">
        <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Loslegen statt Demo buchen.
        </h2>
        <p className="mt-4 max-w-xl text-[17px] leading-[1.5] text-soft">
          Kein Verkaufsgespräch, keine Wartezeit: Schifta startet kostenlos im Browser.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-2.5">
          <Link
            href="/register"
            className="rounded-full bg-primary px-5 py-2.5 text-[15px] font-semibold text-white transition hover:bg-primary/85"
          >
            Kostenlos starten
          </Link>
          <InstallButton variant="card" />
        </div>
      </section>

      {/* Preis & Vergleich — nur belegte Fakten (11.12.2026) */}
      <PriceBand />

      {/* Wissen & Anleitungen — Karten-Raster wie Claudes
          Ressourcen-Bereich (Stefan, 15:09 Uhr) */}
      <section className="py-12 sm:py-24">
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
      <section id="fragen" className="scroll-mt-28 py-16 sm:py-24">
        <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">Fragen, kurz beantwortet.</h2>
        <div className="mt-14 grid gap-x-10 gap-y-10 md:grid-cols-2">
          {faqs.map((f) => (
            <article key={f.q}>
              <h3 className="text-section font-bold tracking-tight">{f.q}</h3>
              <p className="mt-2 text-[17px] leading-[1.5] text-soft">{f.a}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Abschluss: animierte IRIS-Bühne statt statischer CTA-Fläche
          (Stefan, 11.12.2026, 16:05 Uhr) */}
      <div className="py-16 sm:py-24">
        <FinaleBand />
      </div>

      {/* Fuß */}
      <SiteFooter />
      </div>
    </main>
    <SiteChat />
    </div>
  );
}
