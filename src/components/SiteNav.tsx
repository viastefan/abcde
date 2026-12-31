"use client";

import Spitze from "@/components/site/Spitze";
import SiteIcon from "@/components/site/SiteIcon";
import SiteCodeJoin from "./site/SiteCodeJoin";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

// Klassen am Wurzelelement vor dem ersten Bild setzen (im Browser): sonst steht die neue Seite kurz im Schriftbild der alten.
const useVorBild = typeof window === "undefined" ? useEffect : useLayoutEffect;
import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "@/components/Logo";
import SiteAccountButton from "@/components/SiteAccountButton";
import { AppleMark } from "@/components/StoreBadges";

/** Google-Play-Zeichen einfarbig in Schriftfarbe. */
const PlayMono = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden style={{ display: "block", flex: "none" }}>
    <path d="M3.6 2.4c-.3.3-.5.8-.5 1.4v16.4c0 .6.2 1.1.5 1.4l9.3-9.3v-.2L3.6 2.4Zm12.4 12.9-3.1-3.1v-.2l3.1-3.1 3.8 2.2c1 .6 1 1.6 0 2.2l-3.8 2Zm.1-.1-3.2-3.2-9.3 9.3c.3.4.9.4 1.5.1l11-6.2Zm0-6.4L5.1 2.6c-.6-.3-1.2-.3-1.5.1l9.3 9.3 3.2-3.2Z" />
  </svg>
);
import { FUNKTIONEN_SUB, KI_SUB, RES_BILD, RES_ICON, RES_LINK, SITE_NAV } from "@/lib/sitenav";
import { useT } from "@/lib/i18n/client";
import { navKey } from "@/lib/i18n/core";
import SiteLangSwitch from "@/components/SiteLangSwitch";
import NeuMenue from "@/components/neu/NeuMenue";
import { WHATSAPP_NUMMER } from "@/components/KontaktActions";

/**
 * Website-Kopf EXAKT nach dem forma.si-Muster (Stefan, 11.12.2026,
 * 18:36–18:37 Uhr) — mit seiner Präzisierung: Der Header ist NICHT
 * floating/eingerückt, sondern sitzt GANZ OBEN in VOLLER BREITE und
 * bleibt beim Scrollen oben stehen, während der Hero-Container
 * darunter wegrollt. Aufbau wie dort: Logo links, Menü in der Mitte
 * (Desktop), rechts „Kostenlos starten" + der runde Plus-/Menü-Knopf,
 * der das Menü-Panel öffnet (darin: Navigation, Anmelden, Kostenlos
 * starten). Eingeloggt steht rechts das runde Profilbild.
 * Farben laufen über die Modus-Tokens (paper/ink) — in beiden Modi
 * immer voll kontrastiert. Keine Linien: Gliederung nur über Fläche
 * und Abstand.
 */
/**
 * Such-Index des Menüs: alles aus den Menüs, aus dem Fuß und die Werkzeug-Seiten. Steht ein Ziel mehrmals da, zählt der erste Name;
 * darum kommen die ausführlichen zuerst („Fragen & Antworten" vor „Fragen"). Der Fuß liegt in SiteChrome, das diese Datei lädt, deshalb stehen seine Seiten hier noch einmal.
 */
const SUCHE: { href: string; k: string }[] = [
  { href: "/blog", k: navKey("/blog") },
  ...FUNKTIONEN_SUB.map((u) => ({ href: u.href, k: u.key })),
  ...[...RES_LINK, ...RES_BILD, ...RES_ICON].map((u) => ({ href: u.href, k: u.k })),
  ...SITE_NAV.map((n) => ({ href: n.href, k: navKey(n.href) })),
  { href: "/garantie", k: "site.footer.garantie" },
  { href: "/daten", k: "site.nav.daten" },
  { href: "/stundenzettel", k: "site.nav.stundenzettel" },
  { href: "/feiertage", k: "site.nav.feiertage" },
  { href: "/login", k: "site.nav.loginSuche" },
  { href: "/register", k: "site.footer.register" },
  { href: "/konto-loeschen", k: "site.nav.kontoLoeschen" },
  { href: "/impressum", k: "site.footer.impressum" },
  { href: "/datenschutz", k: "site.footer.datenschutz" },
  { href: "/agb", k: "site.footer.agb" },
];

/**
 * Kopf nach dem Vorbild von apple.com (Stefan, 15.12.2026, 20:30 Uhr): schmale,
 * mittige Leiste. Am Rechner nur das S-Zeichen (kein Schriftzug), dann die
 * Seiten, Code, Anmelden. Die graue Info-Leiste darunter (infoBar) gibt es
 * nur auf der Startseite und scrollt mit weg; der Kopf bleibt stehen.
 */
/** Info-Leiste über dem Menü. Stefan, 25.12.2026: „mach mal die Infobar ausblenden oben aktuell". Zum Wiedereinschalten auf true. */
const INFOBAR_AN = false;

export default function SiteNav({ infoBar = false, neu = false }: { infoBar?: boolean; /** /neu: Logo einfarbig, am Handy nur das S und daneben die Start-Taste */ neu?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [barZu, setBarZu] = useState(false);
  const [barWeg, setBarWeg] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  // Leiste schließen (Stefan, 23.12.2026): sie fährt weich nach oben ein, von ihrer echten Höhe auf null. Danach merkt
  // sich das Wurzelelement `bar-zu`: beim Seitenwechsel blitzt sie so nicht mehr kurz auf (das war der Wackler).
  const schliesseBar = () => {
    try { sessionStorage.setItem("schifta-infobar", "x"); } catch { /* egal */ }
    const el = barRef.current;
    if (el) { el.style.height = getComputedStyle(el).height; void el.offsetHeight; }
    setBarWeg(true);
    window.setTimeout(() => { document.documentElement.classList.add("bar-zu"); setBarZu(true); }, 520);
  };
  useVorBild(() => { try { if (document.documentElement.classList.contains("bar-zu") || sessionStorage.getItem("schifta-infobar") === "x") { document.documentElement.classList.add("bar-zu"); setBarZu(true); } } catch { /* egal */ } }, []);
  const pathname = usePathname();
  const { t } = useT();

  const [ddOffen, setDdOffen] = useState(false);
  const [resOffen, setResOffen] = useState(false);
  // Bilder in den Menüs erst holen, wenn sich die Maus bewegt: beim ersten Aufbau zählt jedes Kilobyte (Stefan, 31.12.2026: „Ladezeit perfekt").
  const [bilder, setBilder] = useState(false);
  useEffect(() => {
    const an = () => setBilder(true);
    window.addEventListener("pointermove", an, { once: true, passive: true });
    window.addEventListener("keydown", an, { once: true, passive: true });
    return () => { window.removeEventListener("pointermove", an); window.removeEventListener("keydown", an); };
  }, []);
  useEffect(() => {
    setOpen(false);
    setDdOffen(false);
  }, [pathname]);

  // Handy-Menü: welche Gruppe aufgeklappt ist. Schließt das Menü, klappt sie wieder zu.
  const [mAuf, setMAuf] = useState<"f" | "r" | null>(null);
  useEffect(() => { if (!open) setMAuf(null); }, [open]);
  // Untermenü am Handy (Stefan, 23.12.2026, Vorbild Superchat): Abschnitts-Titel in Versalien, darunter Zeilen mit
  // demselben Zeichen wie am Rechner, Titel und einer Zeile Beschreibung.
  type MPunkt = { href: string; k: string; d?: string; ico: string };
  const menueGruppe = (id: "f" | "r", titel: string, teile: { l: string; p: MPunkt[] }[]) => (
    <div key={id} className={`smx-g${mAuf === id ? " is-auf" : ""}`}>
      <button type="button" className="smx-z" aria-expanded={mAuf === id} onClick={() => setMAuf((v) => (v === id ? null : id))}>
        <span>{titel}</span>
        <svg className="smx-pf" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden><path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <div className="smx-sub">
        <div>
          {teile.map((te) => (
            <div key={te.l} className="smx-teil">
              <p className="smx-l">{t(te.l)}</p>
              {te.p.map((u) => (
                <Link prefetch={false} key={u.href} href={u.href} tabIndex={mAuf === id ? 0 : -1} className={`smx-u${pathname === u.href ? " is-hier" : ""}`}>
                  <SiteIcon name={u.ico} size={44} />
                  <span><b>{t(u.k)}</b>{u.d && <small>{t(u.d)}</small>}</span>
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
  const RES_ZEICHEN: Record<string, string> = { "/blog": "dokumente", "/docs": "vertrag", "/ablauf": "uhr", "/faq": "wunsch", "/vergleich": "preise", "/daten": "schluessel", "/wechsel": "freigabe", "/berufe": "team" };

  // Ab dem ersten Seitenwechsel blendet der Inhalt der neuen Seite kurz weich ein (nur Deckkraft, keine Bewegung).
  // Beim allerersten Laden bleibt alles sofort sichtbar.
  useVorBild(() => () => { document.documentElement.classList.add("hat-nav"); }, []);

  // Ganz oben auf der Startseite strahlt der Verlauf voll, danach wird er etwas tiefer (verlauf.css).
  useVorBild(() => {
    const root = document.documentElement;
    // is-ab: sobald gescrollt wird, bekommt der Kopf sofort seine Fläche (am Handy schien sonst die Überschrift durch).
    const on = () => { root.style.setProperty("--sbw", `${Math.max(0, window.innerWidth - (document.querySelector(".site-scope")?.clientWidth ?? root.clientWidth))}px`); root.classList.toggle("vl-oben", window.scrollY < (pathname === "/" ? window.innerHeight * 0.35 : 12)); root.style.setProperty("--kopf-h", `${document.querySelector<HTMLElement>("header.site-head")?.offsetHeight ?? 72}px`); root.classList.toggle("is-ab", window.scrollY > 6); };
    root.classList.toggle("is-sub", pathname !== "/");
    // Breite der Scrollleiste: damit Footer auf Unterseiten genauso volle Breite bekommt wie auf der Startseite.
    root.style.setProperty("--sbw", `${Math.max(0, window.innerWidth - root.clientWidth)}px`);
    on();
    window.addEventListener("scroll", on, { passive: true });
    const ro = new ResizeObserver(() => on());
    ro.observe(document.body);
    return () => { ro.disconnect(); window.removeEventListener("scroll", on); root.classList.remove("vl-oben"); root.classList.remove("is-ab"); };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    // Scroll-Sperre am Wurzelelement, NICHT am body (14.12.2026): body mit
    // overflow:hidden wird zum Scroll-Container, der klebende Kopf springt
    // dann an den Seitenanfang — gescrollt war das Menü unsichtbar.
    const root = document.documentElement;
    root.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      root.style.overflow = "";
    };
  }, [open ]);

  // „KI" und „Nello" führen beide auf dieselbe Seite.
  const suche = [{ href: "/ki", t: `${t(navKey("/ki"))}: ${t("site.neu.ki.nello")}` }, ...SUCHE.map((x) => ({ href: x.href, t: t(x.k) }))].filter((x, i, alle) => alle.findIndex((y) => y.href === x.href) === i);
  const q = query.trim().toLowerCase(), results = q ? suche.filter((x) => x.t.toLowerCase().includes(q)) : null;

  return (
    <>
      {INFOBAR_AN && infoBar && !barZu && (
        <div ref={barRef} className={`site-bar${barWeg ? " is-zu" : ""}`}>
          <p>
            <span className="site-bar-t">{t("site.bar.text")}</span>
            <span className="site-bar-k">{t("site.bar.kurz")}</span>
            <span className="site-bar-w"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2l0 -7" /><path d="M6 10v-4a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v4" /><path d="M15 7h.01" /><path d="M18 9h.01" /><path d="M18 5h.01" /><path d="M21 3h.01" /><path d="M21 7h.01" /><path d="M21 11h.01" /><path d="M10 7h1" /></svg>{t("site.bar.w1")}</span>
            <span className="site-bar-w"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7a8 4 0 1 0 16 0a8 4 0 1 0 -16 0" /><path d="M4 7c0 .664 .088 1.324 .263 1.965l2.737 10.035c.5 1.5 2.239 2 5 2s4.5 -.5 5 -2c.333 -1 1.246 -4.345 2.737 -10.035a7.45 7.45 0 0 0 .263 -1.965" /></svg>{t("site.bar.w2")}</span>
            <span className="site-bar-w"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 21v-4a4 4 0 1 1 4 4h-4" /><path d="M21 3a16 16 0 0 0 -12.8 10.2" /><path d="M21 3a16 16 0 0 1 -10.2 12.8" /><path d="M10.6 9a9 9 0 0 1 4.4 4.4" /></svg>{t("site.bar.w3")}</span>
            <a href={`https://wa.me/${WHATSAPP_NUMMER}`} target="_blank" rel="noopener noreferrer" className="site-bar-link">{t("site.bar.link")} <span aria-hidden>›</span></a>
          </p>
          <button type="button" className="site-bar-x" aria-label={t("site.stores.close")} onClick={schliesseBar}>
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M2 2l8 8M10 2l-8 8" /></svg>
          </button>
        </div>
      )}
      <header className="site-head sticky top-0 z-50 w-full text-ink">
        <div className="site-nav-in relative flex h-[56px] w-full items-center justify-between pl-3 pr-2.5 sm:pl-3.5 sm:pr-3 lg:pl-4">
          <Link prefetch={false} href="/" aria-label={t("site.nav.home")} className="shrink-0 min-[1180px]:mr-6">
            <span className="site-brand relative top-[3px] inline-flex items-center gap-[6px]"><Logo size={20} flach={neu} /></span>
          </Link>
          <nav
            className="nav-haupt hidden items-center gap-4 text-[12.5px] leading-none font-[580] tracking-[-0.01em] text-ink/75 min-[1180px]:flex"
            aria-label={t("site.nav.main")}
          >
            {SITE_NAV.map((n) =>
              (n.href as string) === "/funktionen" ? (
                <div key={n.href} className={`nav-dd${ddOffen ? " is-auf" : ""}`} onMouseEnter={() => setDdOffen(true)} onMouseLeave={() => setDdOffen(false)}>
                  <button type="button" className="nav-dd-k transition-colors duration-200 hover:text-ink" aria-expanded={ddOffen} aria-haspopup="true" onClick={() => setDdOffen((v) => !v)}>
                    {t(navKey(n.href))}
                    <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                  <div className="nav-dd-p nav-mg" role="menu">
                    {[1, 2].map((g) => (
                      <div key={g} className="nav-mg-sp">
                        <p className="nav-mg-l">{t(`site.dd.g${g}`)}</p>
                        {FUNKTIONEN_SUB.filter((u) => u.g === g).map((u) => (
                          <Link key={u.href} href={u.href} prefetch={false} role="menuitem" onClick={() => setDdOffen(false)} className={pathname === u.href ? "is-hier" : ""}>
                            <i className="dd-si"><SiteIcon name={u.ico} size={neu ? 36 : 32} flach={neu} /></i>
                            <span><b>{t(u.key)}</b><small>{t(u.d)}</small></span>
                          </Link>
                        ))}
                      </div>
                    ))}
                    <Link href="/funktionen" prefetch={false} role="menuitem" onClick={() => setDdOffen(false)} className="nav-mg-karte">
                      <p className="nav-mg-l">{t("site.dd.g3")}</p>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {neu ? <span className="nav-mg-bild"><img src={bilder ? "/media/neu/app/heute.webp?v=3" : undefined} alt="" width={480} height={300} loading="lazy" decoding="async" draggable={false} /></span> : <img src="/media/buero/buero-desktop-poster.webp?v=11" alt="" width={320} height={180} loading="lazy" decoding="async" draggable={false} />}
                      <b>{t("site.dd.k.t")}</b>
                      <small>{t("site.dd.k.p")}</small>
                      <em>{t("site.dd.k.l")}<Spitze /></em>
                    </Link>
                  </div>
                </div>
              ) : (n.href as string) === "/faq" ? (
                <div key={n.href} className={`nav-dd${resOffen ? " is-auf" : ""}`} onMouseEnter={() => setResOffen(true)} onMouseLeave={() => setResOffen(false)}>
                  <button type="button" className="nav-dd-k transition-colors duration-200 hover:text-ink" aria-expanded={resOffen} aria-haspopup="true" onClick={() => setResOffen((v) => !v)}>
                    {t("site.rs.t")}
                    <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                  <div className="nav-dd-p nav-mg nav-rs" role="menu">
                    <div className="nav-mg-sp">
                      <p className="nav-mg-l">{t("site.rs.g1")}</p>
                      {RES_BILD.map((u) => (
                        <Link key={u.href} href={u.href} prefetch={false} role="menuitem" onClick={() => setResOffen(false)} className={`${neu ? "" : "nav-rs-b"}${pathname === u.href ? " is-hier" : ""}`}>
                          {neu ? <i className="dd-si"><SiteIcon name={RES_ZEICHEN[u.href]} size={36} flach /></i>
                            // eslint-disable-next-line @next/next/no-img-element
                            : <img src={bilder ? u.img : undefined} alt="" width={96} height={64} loading="lazy" decoding="async" draggable={false} />}
                          <span><b>{t(u.k)}</b><small>{t(u.d)}</small></span>
                        </Link>
                      ))}
                    </div>
                    <div className="nav-mg-sp">
                      <p className="nav-mg-l">{t("site.rs.g2")}</p>
                      {RES_LINK.map((u) => (
                        <Link key={u.href} href={u.href} prefetch={false} role="menuitem" onClick={() => setResOffen(false)} className={`nav-rs-l${pathname === u.href ? " is-hier" : ""}`}>{t(u.k)}</Link>
                      ))}
                    </div>
                    <div className="nav-mg-sp">
                      <p className="nav-mg-l">{t("site.rs.g3")}</p>
                      {RES_ICON.map((u) => (
                        <Link key={u.href} href={u.href} prefetch={false} role="menuitem" onClick={() => setResOffen(false)} className={pathname === u.href ? "is-hier" : ""}>
                          <i className="dd-si"><SiteIcon name={u.ico} size={neu ? 36 : 32} flach={neu} /></i>
                          <span><b>{t(u.k)}</b><small>{t(u.d)}</small></span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <Link
                  key={n.href}
                  href={n.href}
                  prefetch={false}
                  className={`transition-colors duration-200 hover:text-ink${pathname === n.href ? " is-hier" : ""}`}
                >
                  {t(navKey(n.href))}
                </Link>
              )
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2.5 min-[1180px]:gap-3.5">
            <SiteCodeJoin />
            {!neu && <Link prefetch={false} href="/docs" className="hidden text-[14px] font-[580] text-ink/80 transition-colors hover:text-ink min-[1180px]:inline-flex">
              {t("site.cta.docs")}
            </Link>}
            <span className="hidden sm:contents"><SiteAccountButton /></span>
            {neu && <Link prefetch={false} href="/register?von=menue" className="neu-start">{t("site.cta.start")}</Link>}
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? t("site.nav.menuClose") : t("site.nav.menuOpen")}
              className="site-burger grid h-[40px] w-[40px] shrink-0 place-items-center rounded-full transition min-[1180px]:hidden"
            >
              <span aria-hidden className="sb">
                <span className="sb-l sb-1" />
                <span className="sb-l sb-2" />
              </span>
            </button>
          </div>
        </div>
        {/* Menü (Stefan, 22:19 Uhr): Hintergrund VERDUNKELT,
            smoothes Auf-/Zu-Verhalten, SUCHE im Menü, ruhige
            Typografie, KEINE Linien. Bleibt montiert, damit das
            Schließen weich ausblenden kann. */}
        {neu ? (
          <NeuMenue
            offen={open}
            zu={() => setOpen(false)}
            zeilen={[...SITE_NAV.map((n) => ({ href: n.href as string, t: (n.href as string) === "/faq" ? t("site.rs.t") : t(navKey(n.href)), gruppe: ({ "/funktionen": "f", "/ki": "k", "/faq": "r" } as Record<string, "f" | "k" | "r">)[n.href] })), { href: "/kontakt", t: t("site.nav.kontakt") }]}
            gruppen={{
              f: { titel: t(navKey("/funktionen")), teile: [1, 2].map((g) => ({ l: t(`site.dd.g${g}`), p: FUNKTIONEN_SUB.filter((u) => u.g === g).map((u) => ({ href: u.href, t: t(u.key), d: t(u.d), ico: u.ico })) })) },
              k: { titel: t(navKey("/ki")), teile: [{ l: t("site.neu.menue.ki"), p: KI_SUB.map((u) => ({ href: u.href, t: t(u.t), d: t(u.d), ico: u.ico })) }] },
              r: { titel: t("site.rs.t"), teile: [
                { l: t("site.rs.g1"), p: RES_BILD.map((u) => ({ href: u.href, t: t(u.k), d: t(u.d), ico: RES_ZEICHEN[u.href] ?? "dokumente" })) },
                { l: t("site.rs.g2"), p: RES_LINK.map((u) => ({ href: u.href, t: t(u.k), ico: RES_ZEICHEN[u.href] ?? "dokumente" })) },
                { l: t("site.rs.g3"), p: RES_ICON.filter((u) => u.href !== "/kontakt").map((u) => ({ href: u.href, t: t(u.k), d: u.d ? t(u.d) : undefined, ico: u.ico })) },
              ] },
            }}
            suche={suche}
          />
        ) : (<>
        {open && <button type="button" tabIndex={-1} aria-hidden className="sm-shade" onClick={() => setOpen(false)} />}
        <div
          className={`site-menu absolute inset-x-0 top-full max-h-[calc(100dvh-40px)] overflow-y-auto bg-paper px-4 pb-7 pt-3 shadow-2xl transition-all duration-300 ease-out sm:px-6 lg:px-10 ${
            open ? "is-open visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0"
          }`}
        >
          {/* Handy-Menü (Stefan, 22.12.2026, 19:27 Uhr): ruhige Zeilen in normaler Schriftgröße, Gruppen klappen auf,
              unten zwei Knöpfe nebeneinander. Weiter ohne Linien. Stil am Ende von site-head.css (`smx`). */}
          <div className="smx-suche">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden className="shrink-0 text-faint">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.8-3.8" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("site.nav.search")}
              aria-label={t("site.nav.searchLabel")}
              className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-faint"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label={t("site.nav.searchClear")} className="shrink-0 text-[14px] font-semibold text-soft transition hover:text-ink">
                ✕
              </button>
            )}
          </div>

          {results ? (
            <nav className="smx" aria-label={t("site.nav.results")}>
              {results.length === 0 && (
                <p className="smx-leer">{t("site.nav.notFound", { q: query })}</p>
              )}
              {results.map((n) => (
                <Link prefetch={false} key={n.href} href={n.href} className="smx-z">
                  {n.t}
                </Link>
              ))}
            </nav>
          ) : (
            <nav className="smx" aria-label={t("site.nav.menu")}>
              {SITE_NAV.map((n) =>
                (n.href as string) === "/funktionen" ? menueGruppe("f", t(navKey(n.href)), [1, 2].map((g) => ({ l: `site.dd.g${g}`, p: FUNKTIONEN_SUB.filter((u) => u.g === g).map((u) => ({ href: u.href, k: u.key, d: u.d, ico: u.ico })) })))
                : (n.href as string) === "/faq" ? menueGruppe("r", t("site.rs.t"), [
                    { l: "site.rs.g1", p: RES_BILD.map((u) => ({ href: u.href, k: u.k, d: u.d, ico: RES_ZEICHEN[u.href] ?? "dokumente" })) },
                    { l: "site.rs.g2", p: RES_LINK.map((u) => ({ href: u.href, k: u.k, ico: RES_ZEICHEN[u.href] ?? "dokumente" })) },
                    { l: "site.rs.g3", p: RES_ICON.filter((u) => u.href !== "/kontakt").map((u) => ({ href: u.href, k: u.k, d: u.d, ico: u.ico })) },
                  ])
                : (
                  <Link prefetch={false} key={n.href} href={n.href} className={`smx-z${pathname === n.href ? " is-hier" : ""}`} aria-current={pathname === n.href ? "page" : undefined}>
                    {t(navKey(n.href))}
                  </Link>
                ),
              )}
              <Link prefetch={false} href="/kontakt" className={`smx-z${pathname === "/kontakt" ? " is-hier" : ""}`}>
                {t("site.nav.kontakt")}
              </Link>
            </nav>
          )}
          <SiteLangSwitch className="sm-lang smx-lang" />
          {/* Kleben unten im Menü: auf niedrigen Bildschirmen läuft die Liste darunter durch, die Tasten sind nie abgeschnitten (27.12.2026). */}
          <div className="smx-acts">
            <Link prefetch={false} href="/login" className="smx-b2">{t("site.cta.login")}</Link>
            <Link prefetch={false} href="/register?von=menue" className="site-btn smx-b1">{t("site.cta.start")}</Link>
          </div>
        </div>
        </>)}
      </header>
      {/* Verdunkelung hinter dem Menü — bewusst AUSSERHALB des
          Headers (sein backdrop-blur würde fixed sonst verbiegen). */}
      {/* Nur beim alten Menü: Das neue füllt den ganzen Schirm, diese Fläche läge darüber und finge jeden Tipp ab (gefunden 31.12.2026). */}
      {!neu && <div
        aria-hidden={!open}
        className={`fixed inset-0 z-40 bg-transparent transition-opacity duration-300 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={() => setOpen(false)}
      />}
    </>
  );
}
