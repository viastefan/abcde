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

export function applyTheme(mode: ThemeMode): void {
  document.documentElement.classList.toggle("dark", isDarkActive(mode));
}

export function setThemeMode(mode: ThemeMode): void {
  window.localStorage.setItem(THEME_KEY, mode);
  applyTheme(mode);
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: mode }));
}
