/**
 * Weiches Auf- und Zuklappen (Stefan, 31.12.2026: „bei den Container-Klicks mobil ruckelt es, smooth"). Nur die Höhe wandert, in einem Zug von der jetzigen zur neuen; der Inhalt steht dabei still.
 * Kein Nachschieben der Seite: genau das hat auf dem iPhone geruckelt. Ein zweiter Tipp mitten in der Bewegung kehrt sie von dort aus um.
 */
const lauf = new WeakMap<HTMLElement, Animation>();
export const ruhig = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function falten(el: HTMLElement, von: number, nach: number, fertig?: () => void) {
  lauf.get(el)?.cancel(); lauf.delete(el);
  if (ruhig() || !el.animate || Math.abs(von - nach) < 1) { fertig?.(); return; }
  const clip = el.style.overflow;
  el.style.overflow = "hidden";
  const a = el.animate([{ height: `${von}px` }, { height: `${nach}px` }], { duration: Math.min(560, 300 + Math.abs(nach - von) * 0.45), easing: "cubic-bezier(.32, .72, 0, 1)", fill: "forwards" });
  lauf.set(el, a);
  a.onfinish = () => { if (lauf.get(el) !== a) return; fertig?.(); lauf.delete(el); a.cancel(); el.style.overflow = clip; };
  a.oncancel = () => { el.style.overflow = clip; };
}
/** Höhe ohne die gerade laufende Bewegung. */
export function ruhehoehe(el: HTMLElement) { lauf.get(el)?.cancel(); lauf.delete(el); return el.offsetHeight; }
