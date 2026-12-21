/** Haupt-Navigation der Website — eigenes Modul ohne Abhängigkeiten,
 *  damit SiteChrome und SiteNav sie beide nutzen können, ohne sich
 *  gegenseitig zu importieren. */
export const SITE_NAV = [
  { href: "/funktionen", label: "Funktionen" },
  { href: "/ki", label: "KI" },
  { href: "/marktplatz", label: "Marktplatz" },
  { href: "/reinigung", label: "Reinigung" },
  { href: "/preise", label: "Preise" },
  { href: "/faq", label: "Fragen" },
  { href: "/unternehmen", label: "Unternehmen" },
] as const;

/** Unterseiten unter „Funktionen" (Stefan, 17.12.2026): als Dropdown im Kopf. */
export const FUNKTIONEN_SUB = [
  { href: "/funktionen", key: "site.nav.alle", d: "site.dd.alle" },
  { href: "/konnektoren", key: "site.nav.konnektoren", d: "site.dd.konnektoren" },
  { href: "/sicherheit", key: "site.nav.sicherheit", d: "site.dd.sicherheit" },
  { href: "/wechsel", key: "site.nav.wechsel", d: "site.dd.wechsel" },
  { href: "/gebaeudereinigung", key: "site.nav.gebaeudereinigung", d: "site.dd.gebaeude" },
  { href: "/ablauf", key: "site.dd.ablauf.t", d: "site.dd.ablauf" },
] as const;
