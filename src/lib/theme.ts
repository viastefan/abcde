/**
 * Theme-Wahl (Stefan, 11.12.2026, 15:58 Uhr): Hell / Dunkel / System.
 * Gespeichert pro Nutzer/Gerät (localStorage), gilt sofort appweit —
 * App UND Website laufen über dieselbe .dark-Klasse am <html>.
 * Das Inline-Skript in layout.tsx setzt die Klasse vor dem ersten
 * Paint (kein Blitzen), ThemeSync hält System-Wechsel live nach.
 */
import { applyAccent } from "./accent";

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

/** Anmelden trägt dasselbe Dunkel wie die App (Stefan, 16.12.2026): eine Wahl auf
 *  der Website gilt, sonst die der App bzw. des Geräts. Gleiche Regel in layout.tsx. */
const AUTH_PATHS = /^\/(login|register)(\/|$)/;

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

function isAuthDark(mode: ThemeMode): boolean {
  let site: string | null = null;
  try { site = window.localStorage.getItem(SITE_THEME_KEY); } catch { /* ohne Speicher gilt das Gerät */ }
  return site ? site === "dunkel" : isDarkActive(mode);
}

export function setSiteDark(dark: boolean): void {
  try {
    window.localStorage.setItem(SITE_THEME_KEY, dark ? "dunkel" : "hell");
  } catch {
    /* ohne Speicher gilt die Wahl nur für diese Seite */
  }
  setSchemeNow(dark);
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: dark ? "dunkel" : "hell" }));
}

export function applyTheme(mode: ThemeMode): void {
  const path = window.location.pathname;
  const dark = AUTH_PATHS.test(path) ? isAuthDark(mode) : isSitePath(path) ? isSiteDark() : isDarkActive(mode);
  setSchemeNow(dark);
  applyAccent(!isSitePath(path) && !AUTH_PATHS.test(path));
}

/** Klasse, color-scheme und Meta-Tag zusammen setzen: Android/Samsung dunkelt
 *  sonst eine helle Seite selbst ab („Weiß wird schwarz"). */
function setSchemeNow(dark: boolean): void {
  const h = document.documentElement;
  h.classList.toggle("dark", dark);
  h.style.colorScheme = dark ? "dark" : "light";
  let cs = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!cs) {
    cs = document.createElement("meta");
    cs.name = "color-scheme";
    document.head.appendChild(cs);
  }
  cs.content = dark ? "dark" : "light";
}

export function setThemeMode(mode: ThemeMode): void {
  window.localStorage.setItem(THEME_KEY, mode);
  applyTheme(mode);
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: mode }));
}
