import Logo from "@/components/Logo";
import Falten from "./Falten";
import Link from "next/link";
import StoreBadges, { AppleMark, PlayMark } from "@/components/StoreBadges";
import { APPSTORE_DA, PLAY_DA } from "@/lib/stores";
import { ConsentOpenButton } from "@/components/CookieBanner";
import { SITE_FOOTER_COLS } from "@/components/SiteChrome";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import NeuWahl from "./NeuWahl";
import s from "./fuss.module.css";

/**
 * Fuß der neuen Startseite (Stefan, 30.12.2026: „erheblich verbessern, unten nicht so viel Abstand und kein Gradient"): ein ganz hellgraues Band über die volle Breite, ohne Rand und Ecken, ohne Bild.
 * Aufbau wie der Fuß von patreon.com (Stefan, 31.12.2026): oben fünf Spalten mit Verweisen, darunter die Store-Marken, dann eine Zeile mit Sprache und Ansicht links, Instagram in der Mitte und dem Namen rechts. Der Newsletter ist seit 31.12.2026 draußen.
 * Inhalt und Bausteine sind die des alten Fußes (SiteFooter in SiteChrome.tsx), der für die alte Website unverändert bleibt.
 */
export default async function NeuFuss() {
  const { t } = await getServerT();
  const [produkt, branchen, hilfe, recht] = SITE_FOOTER_COLS;
  // „Docs & Hilfe" gehört zu den Ressourcen, wie im Menü (Stefan, 31.12.2026).
  const docs = hilfe.links.filter((l) => l.href === "/docs");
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
      <Falten />
      <footer className={s.fuss}>
        <div className={s.karte}>
          {/* Nur am Handy (Stefan, 02.01.2027): der Name groß, darunter runde Zeichen. */}
          <div className={s.marke}>
            <Link prefetch={false} href="/" aria-label={BRAND.name}><Logo size={34} flach /></Link>
            <div>
              <a href="https://www.instagram.com/stundello" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="4" y="4" width="16" height="16" rx="4.8" /><circle cx="12" cy="12" r="3.6" /><circle cx="16.4" cy="7.6" r=".7" fill="currentColor" /></svg></a>
              <Link prefetch={false} href="/kontakt" aria-label={t("site.nav.kontakt")}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 20a8 8 0 1 0-7.1-4.3L4 20l4.3-.9A8 8 0 0 0 12 20z" /></svg></Link>
              <Link prefetch={false} href="/download" aria-label={t("site.stores.bald.title")}><AppleMark size={18} /></Link>
              <Link prefetch={false} href="/download" aria-label="Google Play"><PlayMark size={16} /></Link>
            </div>
          </div>
          <div className={s.mitte}>
            {spalte({ title: produkt.title, links: produkt.links.slice(0, halb) })}
            {spalte({ title: "site.rs.t", links: [...docs, ...produkt.links.slice(halb)] })}
            {spalte(branchen)}
            {spalte({ title: hilfe.title, links: hilfe.links.filter((l) => l.href !== "/docs") })}
            {spalte(recht)}
          </div>
          <div className={s.unten}>
            {APPSTORE_DA || PLAY_DA ? <StoreBadges ganz /> : <span className={s.bald}><i><AppleMark size={14} /></i><i><PlayMark size={12} /></i>{t("site.stores.bald.title")}</span>}
            <NeuWahl />
            <ConsentOpenButton className={s.keks} />
            <a className={s.insta} href="https://www.instagram.com/stundello" target="_blank" rel="noopener noreferrer">
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden><defs><radialGradient id="neu-ig" cx="30%" cy="107%" r="150%"><stop offset="0" stopColor="#fdf497" /><stop offset=".05" stopColor="#fdf497" /><stop offset=".45" stopColor="#fd5949" /><stop offset=".6" stopColor="#d6249f" /><stop offset=".9" stopColor="#285AEB" /></radialGradient></defs><rect width="24" height="24" rx="6.5" fill="url(#neu-ig)" /><rect x="5.2" y="5.2" width="13.6" height="13.6" rx="4" fill="none" stroke="#fff" strokeWidth="1.7" /><circle cx="12" cy="12" r="3.3" fill="none" stroke="#fff" strokeWidth="1.7" /><circle cx="16.1" cy="7.9" r="1" fill="#fff" /></svg>
              @stundello
            </a>
            <span className={s.jahr}>© {new Date().getFullYear()} {BRAND.name}</span>
          </div>
          <p className={s.fein}>{t("site.footer.fine")}</p>
        </div>
      </footer>
    </>
  );
}
