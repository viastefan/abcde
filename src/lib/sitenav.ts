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
  { href: "/funktionen", key: "site.nav.alle" },
  { href: "/konnektoren", key: "site.nav.konnektoren" },
  { href: "/sicherheit", key: "site.nav.sicherheit" },
  { href: "/wechsel", key: "site.nav.wechsel" },
  { href: "/gebaeudereinigung", key: "site.nav.gebaeudereinigung" },
  { href: "/probieren", key: "site.nav.probieren" },
] as const;
