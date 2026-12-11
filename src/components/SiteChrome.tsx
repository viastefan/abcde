import Link from "next/link";
import { Inter_Tight } from "next/font/google";
import { BRAND } from "@/lib/brand";
import Logo from "@/components/Logo";

/**
 * Hybrid-Design (Bündel 9, Stefan 11.12.2026): Die Website übernimmt
 * die Schrift der Myulo-Website — Inter Tight, dort ebenfalls per
 * next/font/google geladen (--font-inter-tight). Hier als --font-site
 * nur im Website-Scope (.site-scope in globals.css) aktiv.
 */
export const siteFont = Inter_Tight({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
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
  { href: "/ki", label: "KI" },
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
      { href: "/ki", label: "KI & Konnektoren" },
      { href: "/preise", label: "Preise" },
      { href: "/vergleich", label: "Vergleich" },
      { href: "/sicherheit", label: "Sicherheit" },
    ],
  },
  {
    title: "Branchen",
    links: [{ href: "/reinigung", label: "Reinigung" }],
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

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 -mx-6 bg-paper/90 px-6 backdrop-blur-md lg:-mx-10 lg:px-10">
      <div className="flex items-center justify-between border-b border-divider py-4">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo size={30} animated={false} />
          <span className="text-[19px] font-bold tracking-tight">{BRAND.name}</span>
        </Link>
        <nav className="hidden items-center gap-8 text-[15px] font-medium text-soft md:flex">
          {SITE_NAV.map((n) => (
            <Link key={n.href} href={n.href} className="transition hover:text-ink">
              {n.label}
            </Link>
          ))}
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
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-divider py-12 text-[14px]">
      <div className="grid gap-10 sm:grid-cols-[1.2fr_repeat(4,1fr)]">
        <div>
          <span className="flex items-center gap-2">
            <Logo size={22} animated={false} />
            <span className="text-[16px] font-bold tracking-tight">{BRAND.name}</span>
          </span>
          <p className="mt-3 max-w-[220px] text-[13px] leading-[1.55] text-faint">
            {BRAND.tagline}
          </p>
        </div>
        {SITE_FOOTER_COLS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <p className="text-[12px] font-bold uppercase tracking-wide text-faint">{col.title}</p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-soft transition hover:text-ink">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p className="mt-12 text-[13px] text-faint">
        © {new Date().getFullYear()} {BRAND.name} — Zeiterfassung ohne Zettelwirtschaft.
      </p>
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
      className={`overflow-hidden rounded-[2.6rem] bg-paper shadow-card ring-1 ring-line ${className}`}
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

/** Abschluss-Band jeder öffentlichen Seite: Logo, ein Satz, eine Aktion. */
export function CtaBand({
  title = "Deine Zeiten. Dein Nachweis.",
  text = "Kostenlos starten — direkt im Browser, ohne Download.",
}: {
  title?: string;
  text?: string;
}) {
  return (
    <section className="flex flex-col items-center border-t border-divider py-16 text-center sm:py-24">
      <Logo size={72} animated={false} variant="strong" />
      <h2 className="mt-8 max-w-2xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
        {title}
      </h2>
      <p className="mt-4 max-w-md text-[15px] leading-[1.55] text-soft">{text}</p>
      <Link
        href="/register"
        className="mt-10 rounded-full bg-primary px-9 py-4 text-base font-semibold text-white transition hover:bg-primary/85"
      >
        Kostenlos starten
      </Link>
      <p className="mt-5 text-[13px] font-medium text-faint">
        Kostenlos · Keine Kreditkarte · Direkt im Browser — ohne Download
      </p>
    </section>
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
