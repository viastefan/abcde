/** Haupt-Navigation der Website — eigenes Modul ohne Abhängigkeiten,
 *  damit SiteChrome und SiteNav sie beide nutzen können, ohne sich
 *  gegenseitig zu importieren. */
export const SITE_NAV = [
  { href: "/funktionen", label: "Funktionen" },
  { href: "/ki", label: "KI" },
  { href: "/konnektoren", label: "Konnektoren" },
  { href: "/reinigung", label: "Reinigung" },
  { href: "/preise", label: "Preise" },
  { href: "/faq", label: "Fragen" },
] as const;
