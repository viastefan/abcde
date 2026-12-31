import { MARKT_WEBSITE } from "./market-switch";

/** Haupt-Navigation der Website — eigenes Modul ohne Abhängigkeiten,
 *  damit SiteChrome und SiteNav sie beide nutzen können, ohne sich
 *  gegenseitig zu importieren. */
export const SITE_NAV = [
  { href: "/funktionen", label: "Funktionen" },
  { href: "/ki", label: "KI" },
  ...(MARKT_WEBSITE ? ([{ href: "/marktplatz", label: "Marktplatz" }] as const) : []),
  { href: "/reinigung", label: "Reinigung" },
  { href: "/preise", label: "Preise" },
  { href: "/faq", label: "Fragen" },
  { href: "/unternehmen", label: "Unternehmen" },
] as const;

/** Unterseiten unter „Funktionen" (Stefan, 17.12.2026): als Dropdown im Kopf. */
export const FUNKTIONEN_SUB = [
  { href: "/funktionen", key: "site.nav.alle", d: "site.dd.alle", ico: "aufgaben", g: 1 },
  { href: "/konnektoren", key: "site.nav.konnektoren", d: "site.dd.konnektoren", ico: "zauber", g: 1 },
  { href: "/sicherheit", key: "site.nav.sicherheit", d: "site.dd.sicherheit", ico: "kontrolle", g: 2 },
  { href: "/vergleich", key: "site.nav.vergleich", d: "site.dd.vergleich", ico: "preise", g: 2 },
  { href: "/wechsel", key: "site.nav.wechsel", d: "site.dd.wechsel", ico: "freigabe", g: 2 },
  { href: "/gebaeudereinigung", key: "site.nav.gebaeudereinigung", d: "site.dd.gebaeude", ico: "objekte", g: 2 },
  { href: "/ablauf", key: "site.dd.ablauf.t", d: "site.dd.ablauf", ico: "uhr", g: 1 },
] as const;

/** Alles rund um die KI, im Handy-Menü als eigenes Untermenü (Stefan, 31.12.2026). */
export const KI_SUB = [
  { href: "/ki", t: "site.neu.ki.nello", d: "site.neu.ki.nello.d", ico: "zauber" },
  { href: "/konnektoren", t: "site.nav.konnektoren", d: "site.dd.konnektoren", ico: "wechsel" },
  ...(MARKT_WEBSITE ? ([{ href: "/marktplatz", t: "site.nav.marktplatz", d: "site.neu.ki.markt.d", ico: "objekte" }] as const) : []),
  { href: "/docs", t: "site.rs.docs", d: "site.rs.docs.d", ico: "vertrag" },
] as const;

/** Ressourcen-Menü (Stefan, 22.12.2026): Bildzeilen, Linkliste, Icon-Liste. */
export const RES_BILD = [
  { href: "/blog", img: "/media/buehne/team.webp?v=11", k: "site.rs.blog", d: "site.rs.blog.d" },
  { href: "/docs", img: "/media/buehne/plan.webp?v=11", k: "site.rs.docs", d: "site.rs.docs.d" },
  { href: "/ablauf", img: "/media/buehne/objekte.webp?v=11", k: "site.dd.ablauf.t", d: "site.dd.ablauf" },
] as const;
export const RES_LINK = [
  { href: "/faq", k: "site.rs.faq" },
  { href: "/vergleich", k: "site.nav.vergleich" },
  { href: "/wechsel", k: "site.nav.wechsel" },
  { href: "/berufe", k: "site.rs.berufe" },
] as const;
export const RES_ICON = [
  { href: "/download", ico: "geraet", k: "site.rs.app", d: "site.rs.app.d" },
  { href: "/kontakt", ico: "chat", k: "site.rs.kontakt", d: "site.rs.kontakt.d" },
  { href: "/newsletter", ico: "glocke", k: "site.rs.news", d: "site.rs.news.d" },
] as const;
