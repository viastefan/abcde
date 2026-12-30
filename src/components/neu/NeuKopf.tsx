import Link from "next/link";
import Logo from "@/components/Logo";
import SiteIcon from "@/components/site/SiteIcon";
import SiteCodeJoin from "@/components/site/SiteCodeJoin";
import { FUNKTIONEN_SUB, RES_BILD, RES_ICON, RES_LINK, SITE_NAV } from "@/lib/sitenav";
import { getServerT } from "@/lib/i18n/server";
import { navKey } from "@/lib/i18n/core";
import s from "./kopf.module.css";

/** Kopf der neuen Startseite: Aufbau und Menüs der alten Website (SiteNav), Aussehen neu (Stefan, 30.12.2026: „mach eine Kombi beider"). Bewegung: Regie.tsx */
const Winkel = () => <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
/* eslint-disable @next/next/no-img-element */
const neu = (bild: string) => bild.replace("/media/buehne/", "/media/neu/app/").replace(/\?v=.*/, "?v=1");

export default async function NeuKopf() {
  const { t } = await getServerT();
  const zeile = (u: { href: string; k: string; d?: string; ico?: string; img?: string }) => (
    <Link key={u.href} href={u.href} prefetch={false} className={s.zeile}>
      {u.img ? <img src={neu(u.img)} alt="" width={84} height={54} loading="lazy" /> : u.ico && <SiteIcon name={u.ico} size={36} seide />}
      <span><b>{t(u.k)}</b>{u.d && <small>{t(u.d)}</small>}</span>
    </Link>
  );
  const f = (g: number) => FUNKTIONEN_SUB.filter((u) => u.g === g).map((u) => zeile({ href: u.href, k: u.key, d: u.d, ico: u.ico }));
  const spalte = (l: string, inhalt: React.ReactNode) => <div className={s.spalte}><p>{t(l)}</p>{inhalt}</div>;
  const tafeln: Record<string, React.ReactNode> = {
    "/funktionen": <>
      {spalte("site.dd.g1", f(1))}{spalte("site.dd.g2", f(2))}
      <Link href="/funktionen" prefetch={false} className={s.schau}>
        <p>{t("site.dd.g3")}</p><i><img src="/media/neu/app/team.webp?v=1" alt="" width={1280} height={800} loading="lazy" /></i>
        <b>{t("site.dd.k.t")}</b><small>{t("site.dd.k.p")}</small><em>{t("site.dd.k.l")}</em>
      </Link></>,
    "/faq": <>
      {spalte("site.rs.g1", RES_BILD.map(zeile))}
      {spalte("site.rs.g2", RES_LINK.map((u) => <Link key={u.href} href={u.href} prefetch={false} className={s.wort}>{t(u.k)}</Link>))}
      {spalte("site.rs.g3", RES_ICON.map(zeile))}</>,
  };
  const name = (h: string) => t(h === "/faq" ? "site.rs.t" : navKey(h));
  const nav: string[] = SITE_NAV.map((n) => n.href);
  return (
    <header className={s.kopf} data-neu-kopf>
      <Link href="/neu" className={s.marke} aria-label={t("site.nav.home")}><Logo size={30} seide /></Link>
      <nav className={s.nav} aria-label={t("site.nav.main")}>
        {nav.map((h) => tafeln[h] ? (
          <div key={h} className={s.gruppe} data-gruppe>
            <button type="button" aria-expanded={false}>{name(h)}<Winkel /></button>
            <div className={s.tafel}><div>{tafeln[h]}</div></div>
          </div>
        ) : <Link key={h} href={h} prefetch={false}>{name(h)}</Link>)}
      </nav>
      <div className={s.rechts}>
        <span className={s.code}><SiteCodeJoin /></span>
        <Link prefetch={false} href="/docs" className={s.docs}>{t("site.cta.docs")}</Link>
        <Link prefetch={false} href="/login" className={s.login}>{t("site.cta.login")}</Link>
        <Link prefetch={false} href="/register?von=neu" className={s.start}>{t("site.cta.start")}</Link>
        <details className={s.menue}>
          <summary aria-label={t("site.nav.menu")}><i /><i /></summary>
          <nav aria-label={t("site.nav.menu")}>
            {nav.map((h) => tafeln[h] ? (
              <details key={h} name="neu-menue"><summary>{name(h)}<Winkel /></summary><div>{h === "/faq" ? [...RES_BILD, ...RES_LINK, ...RES_ICON].map((u) => <Link key={u.href} href={u.href} prefetch={false} className={s.wort}>{t(u.k)}</Link>) : [...f(1), ...f(2)]}</div></details>
            ) : <Link key={h} href={h} prefetch={false}>{name(h)}</Link>)}
            <div className={s.unten}><Link prefetch={false} href="/login">{t("site.cta.login")}</Link><Link prefetch={false} href="/register?von=neu" className={s.start}>{t("site.cta.start")}</Link></div>
          </nav>
        </details>
      </div>
    </header>
  );
}
