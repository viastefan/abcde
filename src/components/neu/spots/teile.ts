import { gesicht } from "../Gesichter";
import type { Farben } from "@/lib/korn";
import type { SpotTexte } from "./texte";
import s from "./spots.module.css";

/** Was eine Szene bekommt: ihre Bühne, die Worte, ob das Feld hochkant ist (Handy). */
export type Buehne = { kern: HTMLElement; hinten: HTMLElement; x: SpotTexte; lang: string; hoch: boolean };
export type Szene = { farben: Farben | null; setzen: (t: number) => void };
export type Bau = (b: Buehne) => Szene;

const sicher = (v: string) => v.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Baut Elemente aus einer Liste; der Schlüssel ist der Name, unter dem die Szene sie anspricht. */
export function bau<K extends string>(wurzel: HTMLElement, teile: Record<K, string>): Record<K, HTMLElement> {
  const o = {} as Record<K, HTMLElement>;
  for (const k of Object.keys(teile) as K[]) { const d = document.createElement("div"); d.className = s.stueck; d.innerHTML = teile[k]; d.style.visibility = "hidden"; wurzel.appendChild(d); o[k] = d; }
  return o;
}
export const wort = (v: string, gr = 120, farbe = "var(--schrift)") => `<span class="${s.wort}" style="font-size:${gr}px;color:${farbe}">${sicher(v)}</span>`;
export const klein = (v: string, farbe = "var(--schrift2)") => `<span class="${s.kleintext}" style="color:${farbe}">${sicher(v)}</span>`;
export const roh = sicher;

const HAKEN = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M2.5 6.4l2.3 2.3 4.7-5"/></svg>';
export const haken = (gr = 44) => `<i class="${s.haken}" style="--g:${gr}px">${HAKEN}</i>`;
export const kopf = (name: string, gr: number) => { const g = gesicht(name) as Record<string, string>; return `<i class="${s.kopf}" style="width:${gr}px;height:${gr}px;background-image:${g.backgroundImage};background-position:${g.backgroundPosition};background-size:${g.backgroundSize}"></i>`; };
export const S = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">';
export const zeichen = `<img class="${s.zeichen}" src="/icons/icon-512.png?v=101" alt="">`;

/** Ein Telefon mit echter Dicke: Scheiben hintereinander, vorn der Bildschirm der App. Heller Rahmen, keine Kamera, keine Leiste. */
export function telefon(bilder: string[]) {
  const rand = Array.from({ length: 9 }, (_, i) => `<i style="transform:translateZ(${-i * 2.2}px)${i && i < 8 ? ";filter:brightness(.86)" : ""}"></i>`).join("");
  return `<div class="${s.telefon}">${rand}<span>${bilder.map((b, i) => `<img src="/media/neu/app/handy-${b}.webp?v=6" alt="" data-i="${i}">`).join("")}<b></b></span></div>`;
}
/** Welches Bild auf dem Telefon liegt: f = 1.4 heißt, das zweite schiebt sich gerade über das erste. */
export function schirm(el: HTMLElement, f: number, glanz = 0) {
  el.querySelectorAll<HTMLElement>("img[data-i]").forEach((b, i) => { const x = Math.min(1, Math.max(0, f - i + 1)), v = i ? x : 1; b.style.transform = `translateX(${((1 - v) * 100).toFixed(2)}%)`; b.style.visibility = v > 0 ? "" : "hidden"; b.style.filter = f > i ? `brightness(${(1 - 0.28 * Math.min(1, f - i)).toFixed(3)})` : ""; });
  const l = el.querySelector<HTMLElement>("span > b"); if (l) l.style.transform = `translateX(${(glanz * 160 - 80).toFixed(1)}%) skewX(-18deg)`;
}
/** Zahl, deren Ziffern rollen. v ist der Wert, `fest` die Vorlage mit # für jede Ziffer. */
export function rolle(el: HTMLElement, v: number, muster: string) {
  if (!el.dataset.rolle) {
    el.dataset.rolle = "1";
    el.innerHTML = [...muster].map((c) => (c === "#" ? `<span class="${s.ziffer}"><i>${Array.from({ length: 11 }, (_, i) => `<b>${i % 10}</b>`).join("")}</i></span>` : `<span class="${s.fest}">${sicher(c)}</span>`)).join("");
  }
  const z = [...el.querySelectorAll<HTMLElement>(`.${s.ziffer} > i`)], n = z.length;
  z.forEach((e, i) => { const p = Math.pow(10, n - 1 - i), roh = v / p, g = Math.floor(roh) % 10, r = p === 1 ? roh % 1 : Math.max(0, (roh % 1) * p - (p - 1)); e.style.transform = `translateY(${(-(g + r) / 11 * 100).toFixed(3)}%)`; });
}
