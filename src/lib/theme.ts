/**
 * Theme-Wahl (Stefan, 11.12.2026, 15:58 Uhr): Hell / Dunkel / System.
 * Gespeichert pro Nutzer/Gerät (localStorage), gilt sofort appweit —
 * App UND Website laufen über dieselbe .dark-Klasse am <html>.
 * Das Inline-Skript in layout.tsx setzt die Klasse vor dem ersten
 * Paint (kein Blitzen), ThemeSync hält System-Wechsel live nach.
 */
export type ThemeMode = "hell" | "dunkel" | "system";

export const THEME_KEY = "schifta-theme";
export const THEME_EVENT = "schifta:theme-change";

export function getThemeMode(): ThemeMode {
  if (typeof window === "undefined") return "system";
  const v = window.localStorage.getItem(THEME_KEY);
  return v === "hell" || v === "dunkel" ? v : "system";
}

export function isDarkActive(mode: ThemeMode): boolean {
  if (mode === "dunkel") return true;
  if (mode === "hell") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/**
 * Website (Stefan, 13.12.2026, 18:47 Uhr): Die öffentlichen Seiten sind
 * hell — als Standard, unabhängig von Gerät und App-Einstellung. Dunkel
 * gibt es dort nur, wenn es jemand unten auf der Website selbst wählt
 * (eigener Schlüssel). Die App behält ihre Wahl Hell / Dunkel / System.
 */
export const SITE_THEME_KEY = "schifta-site-theme";
const APP_PATHS = /^\/(app|login|register|einladung|demo-start|passwort-setzen)(\/|$)/;

export function isSitePath(pathname: string): boolean {
  return !APP_PATHS.test(pathname);
}

export function isSiteDark(): boolean {
  try {
    return window.localStorage.getItem(SITE_THEME_KEY) === "dunkel";
  } catch {
    return false;
  }
}

export function setSiteDark(dark: boolean): void {
  try {
    window.localStorage.setItem(SITE_THEME_KEY, dark ? "dunkel" : "hell");
  } catch {
    /* ohne Speicher gilt die Wahl nur für diese Seite */
  }
  document.documentElement.classList.toggle("dark", dark);
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: dark ? "dunkel" : "hell" }));
}

export function applyTheme(mode: ThemeMode): void {
  const dark = isSitePath(window.location.pathname) ? isSiteDark() : isDarkActive(mode);
  document.documentElement.classList.toggle("dark", dark);
}

export function setThemeMode(mode: ThemeMode): void {
  window.localStorage.setItem(THEME_KEY, mode);
  applyTheme(mode);
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: mode }));
}
