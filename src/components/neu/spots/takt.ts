/**
 * Zeitleiste der Spots (Stefan, 31.12.2026: „überall einen 15-Sekunden-Spot, der das ganz ausfüllt"). Jede Szene ist eine reine Funktion der Zeit: setzen(t) stellt alles so,
 * wie es bei t Sekunden aussieht. Dadurch läuft derselbe Spot live auf der Website, lässt sich anhalten und Bild für Bild als Video ausgeben.
 */
export type Kurve = (x: number) => number;
/** Spots auf hellem Grund (Sand, Rosa): dort ist die Schrift dunkel. Alle anderen laufen auf Blau mit weißer Schrift. */
export const HELL = ["schicht", "lohn", "wechsel", "handy"];
export const DAUER = 15;
export const klemm = (x: number) => Math.min(1, Math.max(0, x));
export const gerade: Kurve = (x) => x;
/** schnell los, lang auslaufen */
export const aus: Kurve = (x) => 1 - Math.pow(1 - x, 4.2);
export const ein: Kurve = (x) => x * x * x;
/** weich an, weich aus, mit Zug in der Mitte */
export const weich: Kurve = (x) => (x < 0.5 ? 8 * x ** 4 : 1 - Math.pow(-2 * x + 2, 4) / 2);
/** ein Hauch darüber hinaus und zurück */
export const feder: Kurve = (x) => (x >= 1 ? 1 : 1 - Math.exp(-6.2 * x) * Math.cos(7.4 * x));

/** Wie weit ist t zwischen a und b, 0 bis 1 */
export const teil = (t: number, a: number, b: number, k: Kurve = aus) => k(klemm((t - a) / (b - a)));
/** Wert entlang fester Punkte [Zeit, Wert, Kurve bis dorthin] */
export function bahn(t: number, p: [number, number, Kurve?][]) {
  if (t <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (t < p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (p[i][2] ?? weich)((t - p[i - 1][0]) / (p[i][0] - p[i - 1][0]));
  return p[p.length - 1][1];
}
/** kommt zwischen a und b, geht zwischen c und d */
export const da = (t: number, a: number, b: number, c: number, d: number) => teil(t, a, b) * (1 - teil(t, c, d, weich));

export type Lage = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number; sx?: number; o?: number; b?: number };
type Mit = HTMLElement & { lage?: string };
/** Stellt ein Element: Ursprung ist immer seine Mitte in der Mitte der Bühne. */
export function setz(el: HTMLElement, l: Lage) {
  const e = el as Mit, o = l.o ?? 1, b = l.b ?? 0;
  if (o < 0.004) { if (e.lage !== "weg") { e.lage = "weg"; e.style.visibility = "hidden"; } return; }
  const n = (v: number | undefined, d = 0) => (v ?? d).toFixed(2);
  const f = `translate(-50%,-50%) translate3d(${n(l.x)}px,${n(l.y)}px,${n(l.z)}px) rotateX(${n(l.rx)}deg) rotateY(${n(l.ry)}deg) rotateZ(${n(l.rz)}deg) scale(${((l.s ?? 1) * (l.sx ?? 1)).toFixed(4)},${(l.s ?? 1).toFixed(4)})`, alles = `${f}|${o.toFixed(3)}|${b.toFixed(1)}`;
  if (e.lage === alles) return;
  e.lage = alles; e.style.visibility = "visible"; e.style.transform = f; e.style.opacity = o > 0.996 ? "" : o.toFixed(3); e.style.filter = b > 0.2 ? `blur(${b.toFixed(1)}px)` : "";
}
/** Verkleinert Worte, die breiter sind als der Platz (andere Sprachen sind oft länger). Die Breite wird einmal gemessen. */
const breiten = new WeakMap<HTMLElement, number>();
export function passt(el: HTMLElement, platz: number) { let b = breiten.get(el); if (!b) { b = el.offsetWidth; if (b) breiten.set(el, b); } return b ? Math.min(1, platz / b) : 1; }
export const stil = (el: HTMLElement, k: string, v: string) => { if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); };
export const text = (el: HTMLElement, v: string) => { if (el.textContent !== v) el.textContent = v; };
