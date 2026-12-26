/**
 * Farbe der App (Stefan, 16.12.2026): statt Kupfer zum Beispiel Weiß, und alles
 * Laufende, Gewählte und Erledigte zieht mit. Dieselbe Rechnung wie
 * ios/Stundello/Design/Accent.swift: hell so weit abgedunkelt, dunkel so weit
 * aufgehellt, dass Text lesbar bleibt. Gilt pro Gerät und nur in der App, nicht
 * auf der Website. Das Skript in layout.tsx setzt sie vor dem ersten Bild.
 */
export const ACCENT_KEY = "schifta-accent";
export const LINK_BLUE = "#5d7a98";
export const ACCENTS: { hex: string; key: string }[] = [
  { hex: LINK_BLUE, key: "acc.links" },
  { hex: "#ffffff", key: "acc.mono" },
  { hex: "#485e75", key: "acc.blue" },
  { hex: "#4d4b43", key: "acc.teal" },
  { hex: "#2e4561", key: "acc.green" },
  { hex: "#7a4de0", key: "acc.violet" },
  { hex: "#d13b7f", key: "acc.pink" },
  { hex: "#c93636", key: "acc.red" },
];

type Rgb = [number, number, number];
const parse = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const hexOf = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Rgb;
const lum = (c: Rgb) => {
  const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
function until(c: Rgb, to: Rgb, against: Rgb, need: number): string {
  for (let i = 0; i <= 20; i++) { const m = mix(c, to, i / 20); if (contrast(m, against) >= need) return hexOf(m); }
  return hexOf(to);
}

/** Hell- und Dunkelwert zu einer gewählten Farbe. */
export function accentTones(hex: string): { l: string; d: string } {
  // Standard (Stefan, 16.12.2026: „weg vom Orange"): kein Braun mehr, das Graublau der Marke (26.12.2026).
  if (hex === LINK_BLUE) return { l: "#5d7a98", d: "#9db4cc" };
  const c = parse(hex);
  if (Math.max(...c) - Math.min(...c) < 23) return { l: "#0a132a", d: "#faf8f6" };
  return { l: until(c, [0, 0, 0], [255, 255, 255], 4.6), d: until(c, [255, 255, 255], [18, 17, 16], 6.5) };
}

export function getAccent(): string {
  try {
    const v = JSON.parse(window.localStorage.getItem(ACCENT_KEY) || "null") as { hex?: string } | null;
    return v?.hex && /^#[0-9a-f]{6}$/i.test(v.hex) && !["#c2581f", "#48463f"].includes(v.hex.toLowerCase()) ? v.hex.toLowerCase() : LINK_BLUE;
  } catch {
    return LINK_BLUE;
  }
}

/** Farbe setzen. Gilt nur in der App, nicht auf der Website. */
export function applyAccent(inApp: boolean, hex = getAccent()): void {
  const h = document.documentElement;
  h.classList.toggle("has-accent", inApp);
  h.classList.toggle("own-accent", inApp && hex !== LINK_BLUE);
  if (!inApp) return;
  const { l, d } = accentTones(hex);
  h.style.setProperty("--acc-l", l);
  h.style.setProperty("--acc-d", d);
}

export function setAccent(hex: string): void {
  try {
    if (hex === LINK_BLUE) window.localStorage.removeItem(ACCENT_KEY);
    else window.localStorage.setItem(ACCENT_KEY, JSON.stringify({ hex, ...accentTones(hex) }));
  } catch { /* ohne Speicher gilt die Wahl bis zum Neuladen */ }
  applyAccent(true, hex);
}
