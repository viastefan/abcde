/**
 * Zeichen-Stil (Stefan, 22.12.2026): Standard sind die ruhigen Linien-Zeichen; wer mag, stellt unter
 * Erscheinungsbild auf die 3D-Zeichen um. Gespeichert pro Gerät, gilt sofort in der ganzen App
 * (Klasse `icons-3d` am <html>, Tausch in styles/zeichen-glas.css). Das Skript in layout.tsx setzt sie vor dem ersten Bild.
 */
export type IconStyle = "linie" | "3d";
export const ICON_STYLE_KEY = "schifta-icons";

export function getIconStyle(): IconStyle {
  if (typeof window === "undefined") return "linie";
  try { return window.localStorage.getItem(ICON_STYLE_KEY) === "3d" ? "3d" : "linie"; } catch { return "linie"; }
}

export function setIconStyle(v: IconStyle) {
  try { window.localStorage.setItem(ICON_STYLE_KEY, v); } catch { /* ohne Speicher gilt die Wahl bis zum Neuladen */ }
  document.documentElement.classList.toggle("icons-3d", v === "3d");
}
