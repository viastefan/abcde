import qrcode from "qrcode-generator";

/**
 * Der QR-Code im Stundello-Stil (Stefan, 28.12.2026, 12:26: „viel moderner"): weiche, zusammenlaufende Punkte, runde Augen, in der Mitte
 * Platz fürs S. Fehlerkorrektur H, damit er mit Zeichen in der Mitte, auf Papier und mit Kratzern lesbar bleibt.
 * Ergibt einen Pfad in Modul-Einheiten, gleich für Druck und Bildschirm.
 */
export type SignQr = { n: number; d: string; hole: { at: number; size: number } };
export function signQr(text: string): SignQr {
  const q = qrcode(0, "H"); q.addData(text); q.make();
  const n = q.getModuleCount(), size = 7, at = (n - size) / 2;
  const eye = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const on = (r: number, c: number) => r >= 0 && c >= 0 && r < n && c < n && !eye(r, c) && !(r >= at && r < at + size && c >= at && c < at + size) && q.isDark(r, c);
  const f = (v: number) => String(Math.round(v * 1000) / 1000), R = .5;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!on(r, c)) continue;
    const u = on(r - 1, c), l = on(r, c - 1), b = on(r + 1, c), e = on(r, c + 1);
    // Eine Ecke ist rund, wenn dort kein Nachbar anschließt.
    const tl = u || l ? 0 : R, tr = u || e ? 0 : R, br = b || e ? 0 : R, bl = b || l ? 0 : R;
    d += box(c, r, 1, 1, [tl, tr, br, bl], f);
  }
  // Die äußeren Ecken der Augen bleiben unter 1: runder erkennen ältere Leser den Code nicht mehr (mit zwei Lesern gemessen).
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) d += box(x, y, 7, 7, [.85, .85, .85, .85], f) + hole(x + 1, y + 1, 5, 5, .7, f) + box(x + 2, y + 2, 3, 3, [1, 1, 1, 1], f);
  return { n, d, hole: { at, size } };
}
const K = .5523;
function box(x: number, y: number, w: number, h: number, [a, b, c, e]: number[], f: (v: number) => string) {
  const p = (...v: number[]) => v.map(f).join(" ");
  return `M${p(x + a, y)}L${p(x + w - b, y)}${b ? `C${p(x + w - b + b * K, y, x + w, y + b - b * K, x + w, y + b)}` : ""}L${p(x + w, y + h - c)}${c ? `C${p(x + w, y + h - c + c * K, x + w - c + c * K, y + h, x + w - c, y + h)}` : ""}L${p(x + e, y + h)}${e ? `C${p(x + e - e * K, y + h, x, y + h - e + e * K, x, y + h - e)}` : ""}L${p(x, y + a)}${a ? `C${p(x, y + a - a * K, x + a - a * K, y, x + a, y)}` : ""}Z`;
}
/** Gegenläufig gezeichnet, damit es überall ein Loch wird. */
function hole(x: number, y: number, w: number, h: number, r: number, f: (v: number) => string) {
  const p = (...v: number[]) => v.map(f).join(" ");
  return `M${p(x + r, y)}C${p(x + r - r * K, y, x, y + r - r * K, x, y + r)}L${p(x, y + h - r)}C${p(x, y + h - r + r * K, x + r - r * K, y + h, x + r, y + h)}L${p(x + w - r, y + h)}C${p(x + w - r + r * K, y + h, x + w, y + h - r + r * K, x + w, y + h - r)}L${p(x + w, y + r)}C${p(x + w, y + r - r * K, x + w - r + r * K, y, x + w - r, y)}Z`;
}
