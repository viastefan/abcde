import Link from "next/link";
import { Manrope } from "next/font/google";
import { BRAND } from "@/lib/brand";
import Logo from "@/components/Logo";
import SiteNav from "@/components/SiteNav";
import { ConsentOpenButton } from "@/components/CookieBanner";
import FinaleBand from "@/components/FinaleBand";
import SiteLangSwitch from "@/components/SiteLangSwitch";
import SiteThemeSwitch from "@/components/SiteThemeSwitch";
import { getServerT } from "@/lib/i18n/server";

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

// Die Haupt-Navigation liegt in lib/sitenav (eigenes Modul): SiteNav
// importierte sie von hier, während diese Datei SiteNav importiert —
// ein Kreis-Import, der im Browser „Cannot access … before
// initialization" warf, sobald das Website-Bündel geladen wurde.
export { SITE_NAV } from "@/lib/sitenav";

/** Fußzeile mit dem vollen Seitenbaum — jede öffentliche Seite von überall erreichbar.
 *  Titel und Labels sind Schlüssel aus lib/i18n/site.ts. */
export const SITE_FOOTER_COLS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "site.footer.produkt",
    links: [
      { href: "/funktionen", label: "site.nav.funktionen" },
      { href: "/marktplatz", label: "site.nav.marktplatz" },
      { href: "/probieren", label: "site.nav.probieren" },
      { href: "/ablauf", label: "site.footer.ablauf" },
      { href: "/konnektoren", label: "site.footer.konnektoren" },
      { href: "/preise", label: "site.nav.preise" },
      { href: "/wechsel", label: "site.footer.wechsel" },
      { href: "/sicherheit", label: "site.footer.sicherheit" },
    ],
  },
  {
    title: "site.footer.branchen",
    links: [
      { href: "/reinigung", label: "site.nav.reinigung" },
      { href: "/gebaeudereinigung", label: "site.footer.gebaeude" },
      { href: "/berufe", label: "site.footer.berufe" },
    ],
  },
  {
    title: "site.footer.hilfe",
    links: [
      { href: "/faq", label: "site.footer.faq" },
      { href: "/kontakt", label: "site.nav.kontakt" },
      { href: "/login", label: "site.nav.login" },
      { href: "/register", label: "site.footer.register" },
    ],
  },
  {
    title: "site.footer.recht",
    links: [
      { href: "/impressum", label: "site.footer.impressum" },
      { href: "/datenschutz", label: "site.footer.datenschutz" },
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
export async function SiteFooter() {
  const { t } = await getServerT();
  return (
    <footer className="site-foot mx-auto w-full max-w-6xl px-5 py-14 text-soft sm:px-8 sm:py-20 lg:px-10">
      <div className="flex flex-col gap-12">
        <div>
          <Logo size={30} animated={false} live />
          <p className="mt-5 max-w-[380px] leading-[1.5]">
            {t("site.footer.text")}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-10 lg:grid-cols-4">
          {SITE_FOOTER_COLS.map((col) => (
            <nav key={col.title} aria-label={t(col.title)}>
              <p className="font-bold text-ink">{t(col.title)}</p>
              <ul className="mt-4 flex flex-col gap-2.5">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="transition hover:text-ink">
                      {t(l.label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <SiteLangSwitch className="mt-14" />
      <SiteThemeSwitch className="mt-4" />
      {/* Kleine Rechtszeile wie bei forma-si.de (Stefan, 13.12.2026). */}
      <div className="site-foot-legal mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 pt-6 text-[14px] font-medium text-faint">
        <span>© {new Date().getFullYear()} {BRAND.name}</span>
        <Link href="/impressum" className="transition-colors hover:text-ink">{t("site.footer.imprint")}</Link>
        <Link href="/datenschutz" className="transition-colors hover:text-ink">{t("site.footer.privacy")}</Link>
        <ConsentOpenButton className="transition-colors hover:text-ink" />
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
      <h1 className="max-w-4xl">
        {title}
      </h1>
      <p className="mt-6 max-w-2xl text-soft">{text}</p>
      {children}
    </section>
  );
}

export { PhoneShot } from "@/components/PhoneShot";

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
    <FinaleBand />
  );
}

/** Kleine ehrliche Kennzeichnung für Stücke, die gebaut sind, aber erst mit dem nächsten Update live gehen (Bündel 7/8). */
export async function UpdateChip() {
  const { t } = await getServerT();
  return (
    <span className="inline-flex items-center rounded-full px-3 py-1 text-[14px] font-bold tg tg-violet">
      {t("site.update.chip")}
    </span>
  );
}
