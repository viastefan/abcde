"use client";

import { useEffect, useRef } from "react";
import { Seide } from "@/lib/seide";
import s from "./neu.module.css";

/**
 * Alle kleinen Nellos einer Seite teilen sich EINE Grafikfläche (WebGL) und eine Uhr; jede Stelle ist nur ein einfaches Bild, in das die fertige Kugel kopiert wird.
 * Vorher hatte jede ihre eigene: Browser erlauben davon nur eine Handvoll und zeigten sonst das kaputte Kästchen (Stefans Bilder vom 30.12.2026).
 */
type Stelle = { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D; size: number; ruhe: number; t: number; laut: number; form: number; breit: number; da: boolean; ab: number; bis: number };
const MAX = 860;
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
  g.malen({ x: r, y: r, radius: r - 1, t: x.t, ruhe: x.ruhe, kraft: 1.25 + 0.35 * x.form, mund: [x.form, x.laut, x.breit] }, x.size, x.size, n);
  x.ctx.clearRect(0, 0, n, n);
  x.ctx.drawImage(flaeche!, 0, MAX - n, n, n, 0, 0, n, n);
  x.c.dataset.da = "1";
}

const lauf = (jetzt: number) => {
  uhr = requestAnimationFrame(lauf);
  const dt = Math.min((jetzt - vorher) / 1000, 0.05); vorher = jetzt;
  if (document.hidden) return;
  for (const x of stellen) {
    if (!x.da) continue;
    // Sprechen: gut vier Silben je Sekunde, ungleich betont und mal spitz, mal breit; dazwischen schließen sich die Lippen kurz.
    const drin = jetzt > x.ab && jetzt < x.bis ? Math.min(1, (jetzt - x.ab) / 260, (x.bis - jetzt) / 320) : 0, z = jetzt / 1000;
    const silbe = Math.pow(Math.abs(Math.sin(z * 13.2)), 1.3) * (0.62 + 0.38 * Math.sin(z * 5.1 + 1.3)) * (Math.sin(z * 2.3) > -0.86 ? 1 : 0.1);
    x.laut += (drin * silbe - x.laut) * (1 - Math.exp(-dt * 26));
    x.form += (Math.min(1, drin * 1.15) - x.form) * (1 - Math.exp(-dt * 7));
    x.breit += (0.98 - 0.16 * x.laut + 0.05 * Math.sin(z * 3.7) - x.breit) * (1 - Math.exp(-dt * 18));
    x.t += dt * (1 + 1.2 * drin);
    malen(x);
  }
};

/** Der kleine Nello aus Seide, frei gefaltet wie in Stefans Aufnahme; spricht er, formt der Stoff einen Mund. Rechnet nur, solange er zu sehen ist. */
export default function NelloSeide({ size = 72, ruhe = 0, rede, dauer = 0 }: { size?: number; /** 0 faltet sich frei, 1 bleibt fast rund (für kleine Plätze im Text) */ ruhe?: number; /** wechselt mit jedem neuen Satz: Nello spricht dann `dauer` Millisekunden lang */ rede?: number; dauer?: number }) {
  const cv = useRef<HTMLCanvasElement>(null), stelle = useRef<Stelle | null>(null);
  useEffect(() => {
    const c = cv.current!, ctx = c.getContext("2d");
    if (!ctx) return;
    c.width = c.height = Math.min(MAX, Math.round(size * Math.min(window.devicePixelRatio || 1, 2)));
    const x: Stelle = { c, ctx, size, ruhe, t: 5.2, laut: 0, form: 0, breit: 1, da: true, ab: 0, bis: 0 };
    stelle.current = x; stellen.add(x);
    ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    malen(x);
    const blick = new IntersectionObserver(([e]) => { x.da = e.isIntersecting; });
    blick.observe(c);
    if (!uhr && !ruhig) { vorher = performance.now(); uhr = requestAnimationFrame(lauf); }
    return () => { blick.disconnect(); stellen.delete(x); stelle.current = null; if (!stellen.size) { cancelAnimationFrame(uhr); uhr = 0; } };
  }, [size, ruhe]);
  useEffect(() => { const x = stelle.current; if (!x || rede === undefined) return; const n = performance.now(); if (dauer > 0) { x.ab = n; x.bis = n + dauer; } else x.bis = Math.min(x.bis, n + 260); }, [rede, dauer]);
  return <canvas ref={cv} className={s.nello} style={{ width: size, height: size }} aria-hidden />;
}
