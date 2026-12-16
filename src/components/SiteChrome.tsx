import Link from "next/link";
import { Manrope } from "next/font/google";
import { BRAND } from "@/lib/brand";
import Logo from "@/components/Logo";
import Iris from "@/components/Iris";
import Bewertungen from "@/components/site/Bewertungen";
import StoreBadges from "@/components/StoreBadges";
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
      { href: "/ki", label: "site.nav.ki" },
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
      { href: "/docs", label: "site.nav.docs" },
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
    <footer className="site-foot mx-auto w-full max-w-[1320px] px-3 pb-6 pt-10 text-soft sm:px-5 sm:pb-8 sm:pt-16">
     <div className="site-foot-card">
      <div className="site-foot-grid grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)] lg:gap-20">
        <div className="site-foot-brand">
          <span className="site-foot-mark inline-flex items-center gap-2.5"><Iris size={38} tone="farben" /><Logo size={30} /></span>
          <p className="mt-6 max-w-[400px] text-[17px] leading-[1.5]">
            {t("site.footer.text")}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/register?von=footer" className="site-btn inline-flex h-11 items-center rounded-full px-6 text-[15px] font-bold transition">
              {t("site.cta.start")}
            </Link>
            <Link href="/kontakt" className="site-foot-ghost inline-flex h-11 items-center rounded-full px-6 text-[15px] font-bold text-ink transition">
              {t("site.nav.kontakt")}
            </Link>
          </div>
          <StoreBadges className="site-foot-stores" />
          <Bewertungen className="foot-rev" />
        </div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-4">
          {SITE_FOOTER_COLS.map((col) => (
            <nav key={col.title} aria-label={t(col.title)}>
              <p className="font-bold text-ink">{t(col.title)}</p>
              <ul className="mt-5 flex flex-col gap-3">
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
      <div className="site-foot-bottom mt-16 flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <SiteLangSwitch />
          <SiteThemeSwitch />
        </div>
        <div className="site-foot-legal flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] font-medium text-faint">
          <span>© {new Date().getFullYear()} {BRAND.name}</span>
          <Link href="/impressum" className="transition-colors hover:text-ink">{t("site.footer.imprint")}</Link>
          <Link href="/datenschutz" className="transition-colors hover:text-ink">{t("site.footer.privacy")}</Link>
          <ConsentOpenButton className="transition-colors hover:text-ink" />
        </div>
      </div>
      <p className="site-foot-fine">{t("site.footer.fine")}</p>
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
