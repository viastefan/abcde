import Link from "next/link";
import { Manrope } from "next/font/google";
import { BRAND } from "@/lib/brand";
import Logo from "@/components/Logo";
import SiteNav from "@/components/SiteNav";
import FooterPhrases from "@/components/FooterPhrases";
import { ConsentOpenButton } from "@/components/CookieBanner";
import FinaleBand from "@/components/FinaleBand";

/**
 * Website-Schrift = MANROPE wie in der App (Stefan, 16:27 Uhr: eine
 * Schrift für alles, nur kräftige Schnitte 500–800). Als --font-site
 * im Website-Scope (.site-scope in globals.css) aktiv.
 */
export const siteFont = Manrope({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-site",
  display: "swap",
});

/** Klassen für die Wurzel jeder öffentlichen Seite (Creme + Schrift). */
export const siteScopeClass = `site-scope bg-paper text-ink ${siteFont.variable}`;

/**
 * Gemeinsame Hülle der öffentlichen Website (Bündel 9): Kopf, Fuß,
 * Handy-Rahmen für die echten App-Screens und das Abschluss-CTA-Band.
 * Die Startseite trägt historisch ihre eigene Kopf-/Fuß-Zeile im selben
 * Look; die Unterseiten nutzen diese Bausteine, damit alles aus einem
 * Guss bleibt. Text-Diät gilt auch hier: Überschrift, Kernsatz, Aktion.
 */

export const SITE_NAV = [
  { href: "/funktionen", label: "Funktionen" },
  { href: "/konnektoren", label: "Konnektoren" },
  { href: "/reinigung", label: "Reinigung" },
  { href: "/preise", label: "Preise" },
  { href: "/vergleich", label: "Vergleich" },
  { href: "/faq", label: "Fragen" },
] as const;

/** Fußzeile mit dem vollen Seitenbaum — jede öffentliche Seite von überall erreichbar. */
export const SITE_FOOTER_COLS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Produkt",
    links: [
      { href: "/funktionen", label: "Funktionen" },
      { href: "/ablauf", label: "So funktioniert es" },
      { href: "/konnektoren", label: "KI & Konnektoren" },
      { href: "/preise", label: "Preise" },
      { href: "/vergleich", label: "Vergleich" },
      { href: "/sicherheit", label: "Sicherheit" },
    ],
  },
  {
    title: "Branchen",
    links: [
      { href: "/reinigung", label: "Reinigung" },
      { href: "/berufe", label: "Alle Berufe" },
    ],
  },
  {
    title: "Hilfe",
    links: [
      { href: "/faq", label: "Fragen & Antworten" },
      { href: "/kontakt", label: "Kontakt" },
      { href: "/login", label: "Anmelden" },
      { href: "/register", label: "Registrieren" },
    ],
  },
  {
    title: "Rechtliches",
    links: [
      { href: "/impressum", label: "Impressum" },
      { href: "/datenschutz", label: "Datenschutz" },
    ],
  },
];

/**
 * Kopf der Unterseiten = die gemeinsame Kopfzeile (SiteNav, forma.si-
 * Muster, volle Breite oben). Die Info-Leiste gibt es nur auf der
 * Startseite — die ruft SiteNav direkt mit infoBar auf.
 */
export function SiteHeader() {
  return <SiteNav />;
}

/**
 * Fußzeile nach dem Praxio-Vorbild (Stefan, 11.12.2026, 16:05 Uhr):
 * gleiche Struktur und Vollständigkeit — oben Marke + Beschreibung
 * und der persönliche Kontakt-Block, darunter die Link-Spalten,
 * unten die Abschluss-Zeile mit Frage, Ehrlichkeits-Hinweis und ©.
 * Dunkle Bühne wie bei Praxio, Inhalte und Links von Schifta.
 * (Kein Newsletter-Formular: Schifta hat keinen — statt Fake-Formular
 * stehen die echten Wege: Demo, Chat, Kontakt.)
 */
export function SiteFooter() {
  return (
    <footer className="rounded-[28px] bg-inkfix px-6 py-12 text-[14px] text-paperfix/70 sm:px-10">
      <div className="grid gap-10 pb-9 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <Logo size={30} animated={false} tone="light" />
          <div className="mt-5">
            <FooterPhrases />
          </div>
          <p className="mt-3 max-w-[420px] leading-[1.55]">
            Zeiterfassung für Reinigungsteams: Schicht starten, Rundgang dokumentieren — Rest läuft von selbst.
          </p>
          <p className="mt-3 max-w-[420px] leading-[1.55] text-paperfix/50">
            Verarbeitung in Deutschland, keine US-Tracker.
          </p>
        </div>
        <div>
          <p className="text-[16px] font-bold tracking-tight text-paperfix">Persönlich erreichbar — keine Warteschleife.</p>
          <p className="mt-2 leading-[1.55]">
            Stefan &amp; Ramon antworten selbst.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/kontakt"
              className="rounded-full bg-paper px-4 py-2 text-[14px] font-semibold text-ink transition hover:bg-paper/85"
            >
              Kontakt aufnehmen
            </Link>
            <Link
              href="/#demo"
              className="rounded-full bg-white/10 px-4 py-2 text-[14px] font-semibold text-paperfix transition hover:bg-white/20"
            >
              Demo ausprobieren
            </Link>
          </div>
        </div>
      </div>
      <div className="grid gap-10 pt-9 sm:grid-cols-2 lg:grid-cols-4">
        {SITE_FOOTER_COLS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <p className="text-[13px] font-bold tracking-tight text-paperfix">{col.title}</p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="transition hover:text-paperfix">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mt-10 pt-6">
        <p className="text-[15px] font-bold tracking-tight text-paperfix">Fragen zu Schifta?</p>
        <p className="mt-1.5 max-w-[560px] leading-[1.55]">
          Schreib uns im Chat unten rechts — Antwort meist am selben Werktag.
        </p>
        <p className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-paperfix/50">
          <span>
            © {new Date().getFullYear()} {BRAND.name} — Zeiterfassung ohne Zettelwirtschaft.
          </span>
          <ConsentOpenButton className="font-medium text-paperfix/70 underline-offset-2 transition hover:text-paperfix hover:underline" />
        </p>
      </div>
    </footer>
  );
}

/**
 * Kopf jeder Unterseite: großzügiger Abstand unter der Kopfzeile,
 * eine Headline, ein Kernsatz, optional Aktionen darunter.
 */
export function PageHero({
  title,
  text,
  media,
  children,
}: {
  title: React.ReactNode;
  text: string;
  /** Optionales Element über der Headline (Figur, Gesichter) — außerhalb der H1. */
  media?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className="pt-16 sm:pt-24">
      {media}
      <h1 className="max-w-4xl text-[40px] font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
        {title}
      </h1>
      <p className="mt-6 max-w-xl text-[17px] leading-[1.55] text-soft">{text}</p>
      {children}
    </section>
  );
}

/** Echter App-Screen im Handy-Rahmen — keine Mockup-Behauptung, ein Foto der App. */
export function PhoneShot({
  src,
  alt,
  className = "",
  eager = false,
}: {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  return (
    <div
      className={`overflow-hidden rounded-[2.6rem] bg-paper shadow-card ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={780}
        height={1688}
        loading={eager ? "eager" : "lazy"}
        className="block h-auto w-full"
      />
    </div>
  );
}

/**
 * Abschluss-Band der Unterseiten (Stefan, 11.12.2026, 16:05 Uhr):
 * Die alte statische CTA-Fläche („Dein Betrieb. Ohne Zettel." +
 * Mikrotext) ist überall raus — überall schließt jetzt die animierte
 * IRIS-Bühne (FinaleBand). Die früheren Titel-/Text-Props werden
 * nicht mehr verwendet.
 */
export function CtaBand(_props: { title?: string; text?: string }) {
  void _props;
  return (
    <div className="py-16 sm:py-24">
      <FinaleBand />
    </div>
  );
}

/** Kleine ehrliche Kennzeichnung für Stücke, die gebaut sind, aber erst mit dem nächsten Update live gehen (Bündel 7/8). */
export function UpdateChip() {
  return (
    <span className="inline-flex items-center rounded-full bg-secondary-soft px-3 py-1 text-[12px] font-bold text-secondary">
      Kommt mit dem nächsten Update
    </span>
  );
}
