import { MARKET_ON } from "@/lib/market-switch";
import FinaleBand from "@/components/FinaleBand";
import SiteBanner from "@/components/site/SiteBanner";
import NewsletterForm from "@/components/site/NewsletterForm";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import Logo from "@/components/Logo";
import Bewertungen from "@/components/site/Bewertungen";
import StoreBadges from "@/components/StoreBadges";
import SiteNav from "@/components/SiteNav";
import { ConsentOpenButton } from "@/components/CookieBanner";
import Anfrage from "@/components/site/Anfrage";
import SiteLangSwitch from "@/components/SiteLangSwitch";
import SiteThemeSwitch from "@/components/SiteThemeSwitch";
import { getServerT } from "@/lib/i18n/server";

/**
 * Website-Schrift = MANROPE wie in der App. Die variable Schrift kommt aus dem Layout (--font-manrope),
 * .site-scope setzt --font-site darauf (globals.css). Früher lud diese Datei zusätzlich vier statische
 * Schnitte (500–800): doppelte Downloads, ohne dass die Seite sie brauchte (19.12.2026, Ladezeit).
 */
/** Klassen für die Wurzel jeder öffentlichen Seite (Creme + Schrift). */
export const siteScopeClass = "site-scope bg-paper text-ink";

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
      ...(MARKET_ON ? [{ href: "/marktplatz", label: "site.nav.marktplatz" }] : []),
      { href: "/ablauf", label: "site.footer.ablauf" },
      { href: "/konnektoren", label: "site.footer.konnektoren" },
      { href: "/preise", label: "site.nav.preise" },
      { href: "/wechsel", label: "site.footer.wechsel" },
      { href: "/garantie", label: "site.footer.garantie" },
      { href: "/sicherheit", label: "site.footer.sicherheit" },
      { href: "/daten", label: "site.nav.daten" },
      { href: "/vergleich", label: "site.nav.vergleich" },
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
      { href: "/unternehmen", label: "site.footer.unternehmen" },
      { href: "/login", label: "site.nav.login" },
      { href: "/register", label: "site.footer.register" },
    ],
  },
  {
    title: "site.footer.recht",
    links: [
      { href: "/impressum", label: "site.footer.impressum" },
      { href: "/datenschutz", label: "site.footer.datenschutz" },
      { href: "/agb", label: "site.footer.agb" },
    ],
  },
];

/**
 * Kopf der Unterseiten = die gemeinsame Kopfzeile (SiteNav, forma.si-
 * Muster, volle Breite oben). Die Info-Leiste gibt es nur auf der
 * Startseite — die ruft SiteNav direkt mit infoBar auf.
 */
export function SiteHeader() {
  return <SiteNav infoBar />;
}

/**
 * Fußzeile nach dem Praxio-Vorbild (Stefan, 11.12.2026, 16:05 Uhr):
 * gleiche Struktur und Vollständigkeit — oben Marke + Beschreibung
 * und der persönliche Kontakt-Block, darunter die Link-Spalten,
 * unten die Abschluss-Zeile mit Frage, Ehrlichkeits-Hinweis und ©.
 * Dunkle Bühne wie bei Praxio, Inhalte und Links von Stundello.
 * Newsletter-Anmeldung seit 19.12.2026 (Bestätigung per Mail, lib/newsletter).
 */
export async function SiteFooter() {
  const { t } = await getServerT();
  return (
    <>
    <Anfrage />
    <footer className="site-foot mx-auto w-full max-w-[1320px] px-3 pb-6 pt-10 text-soft sm:px-5 sm:pb-8 sm:pt-16">
     <div className="site-foot-card">
      <div className="site-foot-grid grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)] lg:gap-20">
        <div className="site-foot-brand">
          <div className="site-foot-top">
            <span className="site-foot-mark inline-flex items-center gap-2.5"><Logo size={30} /></span>
            <Bewertungen className="foot-ig" insta />
          </div>
          <p className="mt-6 max-w-[400px] text-[17px] leading-[1.5]">
            {t("site.footer.text")}
          </p>
          <NewsletterForm className="mt-8" />
          <StoreBadges className="site-foot-stores" ganz />
        </div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-4">
          {SITE_FOOTER_COLS.map((col) => (
            <nav key={col.title} aria-label={t(col.title)}>
              <p className="font-bold text-ink">{t(col.title)}</p>
              <ul className="mt-5 flex flex-col gap-3">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link prefetch={false} href={l.href} className="transition hover:text-ink">
                      {t(l.label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <p className="site-foot-fine">{t("site.footer.fine")}</p>
      <div className="site-foot-bottom mt-16 flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <span className="site-foot-copy">© {new Date().getFullYear()} {BRAND.name}</span>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <SiteLangSwitch />
          <SiteThemeSwitch />
        </div>
        <div className="site-foot-legal flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] font-medium text-faint">
          <Link prefetch={false} href="/impressum" className="transition-colors hover:text-ink">{t("site.footer.imprint")}</Link>
          <Link prefetch={false} href="/datenschutz" className="transition-colors hover:text-ink">{t("site.footer.privacy")}</Link>
          <ConsentOpenButton className="transition-colors hover:text-ink" />
        </div>
      </div>
     </div>
    </footer>
    </>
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
    <section className="sbn-kopf sbn-kopf-ph">
      {media}
      <h1>
        {title}
      </h1>
      <p>{text}</p>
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
export function CtaBand(_props: { title?: string; text?: string; variant?: "reinigung" }) {
  void _props.title;
  void _props.text;
  if (_props.variant === "reinigung") {
    return (
      <FinaleBand
        reinigung
        introKey="site.gr.finale.intro"
        ctaKey="site.gr.switch.btn"
        ctaHref="/wechsel"
      />
    );
  }
  return (
    <SiteBanner />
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
