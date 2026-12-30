import Link from "next/link";
import Anfrage from "@/components/site/Anfrage";
import Bewertungen from "@/components/site/Bewertungen";
import NewsletterForm from "@/components/site/NewsletterForm";
import StoreBadges from "@/components/StoreBadges";
import SiteLangSwitch from "@/components/SiteLangSwitch";
import SiteThemeSwitch from "@/components/SiteThemeSwitch";
import { ConsentOpenButton } from "@/components/CookieBanner";
import { SITE_FOOTER_COLS } from "@/components/SiteChrome";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import s from "./fuss.module.css";

/**
 * Fuß der neuen Startseite (Stefan, 30.12.2026: „erheblich verbessern, unten nicht so viel Abstand und kein Gradient"): ein ganz hellgraues Band über die volle Breite, ohne Rand und Ecken, ohne Bild.
 * Aufbau wie der Fuß von patreon.com (Stefan, 31.12.2026): oben fünf Spalten mit Verweisen, darunter die Store-Marken, dann eine Zeile mit Sprache und Ansicht links, Instagram in der Mitte und dem Namen rechts. Der Newsletter steht darunter.
 * Inhalt und Bausteine sind die des alten Fußes (SiteFooter in SiteChrome.tsx), der für die alte Website unverändert bleibt.
 */
export default async function NeuFuss() {
  const { t } = await getServerT();
  const [produkt, branchen, hilfe, recht] = SITE_FOOTER_COLS;
  type Spalte = { title: string; links: readonly { href: string; label: string }[] };
  const spalte = (c: Spalte) => (
    <nav key={c.title} aria-label={t(c.title)}>
      <p>{t(c.title)}</p>
      <ul>{c.links.map((l) => <li key={l.href}><Link prefetch={false} href={l.href}>{t(l.label)}</Link></li>)}</ul>
    </nav>
  );
  // Fünf gleich breite Spalten wie bei Patreon: die lange Produktliste teilt sich in zwei.
  const halb = Math.ceil(produkt.links.length / 2);
  return (
    <>
      <Anfrage />
      <footer className={s.fuss}>
        <div className={s.karte}>
          <div className={s.mitte}>
            {spalte({ title: produkt.title, links: produkt.links.slice(0, halb) })}
            {spalte({ title: "site.rs.t", links: produkt.links.slice(halb) })}
            {spalte(branchen)}
            {spalte(hilfe)}
            {spalte(recht)}
          </div>
          <div className={s.laeden}><StoreBadges ganz /></div>
          <div className={s.unten}>
            <div className={s.pillen}>
              <SiteLangSwitch />
              <SiteThemeSwitch />
              <ConsentOpenButton className={s.keks} />
            </div>
            <Bewertungen insta />
            <span>© {new Date().getFullYear()} {BRAND.name}</span>
          </div>
          <div className={s.brief}><NewsletterForm neu /></div>
          <p className={s.fein}>{t("site.footer.fine")}</p>
        </div>
      </footer>
    </>
  );
}
