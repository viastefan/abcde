"use client";

import { useEffect, useRef } from "react";
import { nahe } from "@/lib/nahe";
import { Seide } from "@/lib/seide";
import s from "./neu.module.css";

/**
 * Alle kleinen Nellos einer Seite teilen sich EINE Grafikfläche (WebGL) und eine Uhr; jede Stelle ist nur ein einfaches Bild, in das die fertige Kugel kopiert wird.
 * Vorher hatte jede ihre eigene: Browser erlauben davon nur eine Handvoll und zeigten sonst das kaputte Kästchen (Stefans Bilder vom 30.12.2026).
 */
type Stelle = { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D; size: number; ruhe: number; t: number; pendel: number; w: number; laut: number; form: number; da: boolean; ab: number; bis: number };
const MAX = 860, ANFANG = 5.2;
const stellen = new Set<Stelle>();
let flaeche: HTMLCanvasElement | null = null, seide: Seide | null = null, uhr = 0, vorher = 0, ruhig = false;

function bereit(): Seide | null {
  if (seide && !seide.gl.isContextLost()) return seide;
  if (!flaeche) {
    flaeche = document.createElement("canvas"); flaeche.width = flaeche.height = MAX;
    flaeche.addEventListener("webglcontextlost", (e) => { e.preventDefault(); seide = null; for (const x of stellen) delete x.c.dataset.da; });
    flaeche.addEventListener("webglcontextrestored", () => { seide = null; for (const x of stellen) malen(x); });
  }
  return (seide = Seide.auf(flaeche));
}

function malen(x: Stelle) {
  const g = bereit(); if (!g) return;
  const n = x.c.width, r = x.size / 2;
  g.malen({ x: r, y: r, radius: (r - 1) * (1 - 0.13 * x.form + 0.13 * x.laut), t: x.t, ruhe: x.ruhe, kraft: 1.25 + 0.35 * x.form + 0.25 * x.laut }, x.size, x.size, n);
  x.ctx.clearRect(0, 0, n, n);
  x.ctx.drawImage(flaeche!, 0, MAX - n, n, n, 0, 0, n, n);
  x.c.dataset.da = "1";
}

const lauf = (jetzt: number) => {
  uhr = requestAnimationFrame(lauf);
  const dt = Math.max(0, Math.min((jetzt - vorher) / 1000, 0.05)); vorher = jetzt;
  if (document.hidden) return;
  for (const x of stellen) {
    if (!x.da) continue;
    // Sprechen: gut vier Silben je Sekunde, ungleich betont. Die Welle atmet im Takt der Stimme, sie formt keinen Mund (Stefan, 31.12.2026).
    const drin = jetzt > x.ab && jetzt < x.bis ? Math.min(1, (jetzt - x.ab) / 260, (x.bis - jetzt) / 320) : 0, z = jetzt / 1000;
    const silbe = Math.pow(Math.abs(Math.sin(z * 13.2)), 1.3) * (0.62 + 0.38 * Math.sin(z * 5.1 + 1.3)) * (Math.sin(z * 2.3) > -0.86 ? 1 : 0.1);
    x.laut += (drin * silbe - x.laut) * (1 - Math.exp(-dt * 26));
    x.form += (Math.min(1, drin * 1.15) - x.form) * (1 - Math.exp(-dt * 7));
    if (x.pendel) { x.w += dt * (0.9 + 1.5 * drin); x.t = ANFANG + x.pendel * (0.5 - 0.5 * Math.cos(x.w)); } else x.t += dt * (1 + 1.9 * drin);
    malen(x);
  }
};

/** Die blaue Welle aus Seide, Nellos Zeichen fürs Sprechen; redet er, bewegt sie sich schneller und atmet im Takt. Rechnet nur, solange er zu sehen ist. */
export default function NelloSeide({ size = 72, ruhe = 0, pendel = 0, rede, dauer = 0 }: { size?: number; /** über 0: dreht sich nicht weiter, sondern schwingt nur so weit aus seiner Anfangslage und zurück */ pendel?: number; /** 0 faltet sich frei, 1 bleibt fast rund (für kleine Plätze im Text) */ ruhe?: number; /** wechselt mit jedem neuen Satz: Nello spricht dann `dauer` Millisekunden lang */ rede?: number; dauer?: number }) {
  const cv = useRef<HTMLCanvasElement>(null), stelle = useRef<Stelle | null>(null);
  useEffect(() => {
    const c = cv.current!, ctx = c.getContext("2d");
    if (!ctx) return;
    c.width = c.height = Math.min(MAX, Math.round(size * Math.min(window.devicePixelRatio || 1, size > 140 && size < 290 ? 3 : 2)));
    const x: Stelle = { c, ctx, size, ruhe, t: ANFANG, pendel, w: 0, laut: 0, form: 0, da: false, ab: 0, bis: 0 };
    stelle.current = x; stellen.add(x);
    ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Gemalt wird erst, wenn die Stelle in die Nähe kommt: beim Laden gehört die Zeit dem Kopfbereich.
    const weg = nahe(c, (da) => { x.da = da; if (da && !c.dataset.da) malen(x); }, "160px");
    if (!uhr && !ruhig) { vorher = performance.now(); uhr = requestAnimationFrame(lauf); }
    return () => { weg(); stellen.delete(x); stelle.current = null; if (!stellen.size) { cancelAnimationFrame(uhr); uhr = 0; } };
  }, [size, ruhe, pendel]);
  useEffect(() => { const x = stelle.current; if (!x || rede === undefined) return; const n = performance.now(); if (dauer > 0) { x.ab = n; x.bis = n + dauer; } else x.bis = Math.min(x.bis, n + 260); }, [rede, dauer]);
  return <canvas ref={cv} className={s.nello} style={{ width: size, height: size }} data-gross={size > 90 || undefined} aria-hidden />;
}
