import Link from "next/link";
import Logo from "@/components/Logo";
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
 * Oben der Newsletter in einer Zeile, darunter Marke und Verweise, unten die schmale Zeile mit Sprache und Rechtlichem.
 * Inhalt und Bausteine sind die des alten Fußes (SiteFooter in SiteChrome.tsx), der für die alte Website unverändert bleibt.
 */
export default async function NeuFuss() {
  const { t } = await getServerT();
  const [produkt, branchen, hilfe, recht] = SITE_FOOTER_COLS;
  const spalte = (c: (typeof SITE_FOOTER_COLS)[number], klasse = "") => (
    <nav key={c.title} aria-label={t(c.title)} className={klasse}>
      <p>{t(c.title)}</p>
      <ul>{c.links.map((l) => <li key={l.href}><Link prefetch={false} href={l.href}>{t(l.label)}</Link></li>)}</ul>
    </nav>
  );
  return (
    <>
      <Anfrage />
      <footer className={s.fuss}>
        <div className={s.karte}>
          <div className={s.brief}><NewsletterForm neu /></div>
          <div className={s.mitte}>
            <div className={s.marke}>
              <Logo size={28} flach />
              <p>{t("site.footer.text")}</p>
              <StoreBadges ganz />
              <Bewertungen insta />
            </div>
            {spalte(produkt, s.lang)}
            <div className={s.stapel}>{spalte(branchen)}{spalte(recht)}</div>
            {spalte(hilfe)}
          </div>
          <div className={s.unten}>
            <span>© {new Date().getFullYear()} {BRAND.name}</span>
            <SiteLangSwitch />
            <SiteThemeSwitch />
            <ConsentOpenButton className={s.keks} />
          </div>
          <p className={s.fein}>{t("site.footer.fine")}</p>
        </div>
      </footer>
    </>
  );
}
