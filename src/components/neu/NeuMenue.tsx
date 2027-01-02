"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import SiteIcon from "@/components/site/SiteIcon";
import { LANGS, LANG_NAMES } from "@/lib/i18n/core";
import { setLang, useT } from "@/lib/i18n/client";
import s from "./menue.module.css";

const CodeFenster = dynamic(() => import("./CodeFenster"), { ssr: false });

export type MenueGruppe = { titel: string; teile: { l: string; p: { href: string; t: string; d?: string; ico: string }[] }[] };
export type MenueZeile = { href: string; t: string; gruppe?: "f" | "k" | "r" };

const Pfeil = ({ d }: { d: string }) => <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

/**
 * Das Menü am Handy (Stefan, 31.12.2026: "Das gefällt mir nicht" zum alten): füllt den ganzen Bildschirm statt halb über der Seite zu hängen.
 * Große ruhige Zeilen; Funktionen, KI und Ressourcen schieben ihre Unterseiten von rechts herein. Unten Nello als Weg zur KI, die beiden Tasten und die vier Sprachen direkt zum Tippen, ohne Aufklappfenster.
 */
export default function NeuMenue({ offen, zu, zeilen, gruppen, suche }: { offen: boolean; zu: () => void; zeilen: MenueZeile[]; gruppen: Record<"f" | "k" | "r", MenueGruppe>; suche: { href: string; t: string }[] }) {
  const { t, lang } = useT(), pfad = usePathname();
  const [da, setDa] = useState(false), [code, setCode] = useState(false), [tief, setTief] = useState<"f" | "k" | "r" | null>(null), [zuletzt, setZuletzt] = useState<"f" | "k" | "r">("f"), [wort, setWort] = useState("");
  useEffect(() => setDa(true), []);
  useEffect(() => { if (offen) return; const id = window.setTimeout(() => { setTief(null); setWort(""); }, 350); return () => window.clearTimeout(id); }, [offen]);
  if (!da) return null;
  const q = wort.trim().toLowerCase(), treffer = q ? suche.filter((x, i) => x.t.toLowerCase().includes(q) && suche.findIndex((y) => y.href === x.href) === i) : null, g = gruppen[tief ?? zuletzt];
  const hin = (href: string) => (href === pfad ? { "aria-current": "page" as const, onClick: zu } : {});
  return createPortal(
    <div className={s.menue} data-offen={offen || undefined} inert={!offen} role="dialog" aria-label={t("site.nav.menu")}>
      <div className={s.rolle} data-tief={tief || undefined}>
        <div className={s.blatt} inert={!!tief}>
          <label className={s.suche}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="6.6" /><path d="M19.6 19.6l-3.7-3.7" /></svg>
            <input value={wort} onChange={(e) => setWort(e.target.value)} placeholder={t("site.nav.search")} aria-label={t("site.nav.searchLabel")} enterKeyHint="search" />
          </label>
          {treffer ? (
            <nav className={s.liste} aria-label={t("site.nav.results")}>
              {treffer.length ? treffer.slice(0, 9).map((x) => <Link prefetch={false} key={x.href} href={x.href} {...hin(x.href)}>{x.t}</Link>) : <p>{t("site.nav.notFound", { q: wort })}</p>}
            </nav>
          ) : (
            <nav className={s.liste} aria-label={t("site.nav.menu")}>
              {zeilen.map((z, i) => {
                const st = { "--i": i } as CSSProperties;
                return z.gruppe
                  ? <button type="button" key={z.href} style={st} aria-expanded={tief === z.gruppe} onClick={() => { setTief(z.gruppe!); setZuletzt(z.gruppe!); }}>{z.t}<Pfeil d="M4.5 2.5 8 6 4.5 9.5" /></button>
                  : <Link prefetch={false} key={z.href} href={z.href} style={st} {...hin(z.href)}>{z.t}</Link>;
              })}
            </nav>
          )}
        </div>
        <div className={s.blatt} inert={!tief}>
          <button type="button" className={s.zurueck} onClick={() => setTief(null)}><Pfeil d="M7.5 2.5 4 6l3.5 3.5" />{g.titel}</button>
          {g.teile.map((x) => (
            <section key={x.l} className={s.teil}>
              <h3>{x.l}</h3>
              <div>{x.p.map((u) => <Link prefetch={false} key={u.href} href={u.href} {...hin(u.href)}><i><SiteIcon name={u.ico} size={38} flach /></i><span><b>{u.t}</b>{u.d && <small>{u.d}</small>}</span></Link>)}</div>
            </section>
          ))}
        </div>
      </div>
      <footer className={s.fuss}>
        <Link prefetch={false} href="/ki" className={s.nello} {...hin("/ki")}>
          <span><b>{t("site.aven.h1")}</b><small>{t("site.neu.menue.ki")}</small></span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/media/nello/koerper-m.webp" alt="" width={363} height={440} loading="lazy" decoding="async" />
        </Link>
        <div className={s.tasten}><Link prefetch={false} href="/login">{t("site.cta.login")}</Link><Link prefetch={false} href="/register?von=menue">{t("site.cta.start")}</Link></div>
        <button type="button" className={s.code} onClick={() => setCode(true)} aria-haspopup="dialog"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3M15 8l2 2" /></svg>{t("site.code.open")}</button>{code && <CodeFenster zu={() => setCode(false)} />}
        <div className={s.sprachen} role="group" aria-label={t("lang.label")}>{LANGS.map((l) => <button type="button" key={l} lang={l} aria-pressed={l === lang} onClick={() => l !== lang && setLang(l)}>{LANG_NAMES[l]}</button>)}</div>
      </footer>
    </div>,
    document.body,
  );
}
