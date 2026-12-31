"use client";

import { useEffect, useRef } from "react";
import { KORN, grund, type Farben } from "@/lib/korn";
import { nahe } from "@/lib/nahe";
import s from "./korn.module.css";

/**
 * Der körnige Farbverlauf als lebendiger Grund (Stefan, 31.12.2026, 23:43: „statt den Wellen diesen Effekt, immer ab jetzt überall"). Füllt den Behälter, in dem er liegt; der braucht `position`, `isolation` und `overflow: hidden`.
 * Eine Farbe je Fläche: `art` aus KORN (lib/korn.ts). Er zieht langsam, rechnet nur, solange man ihn sieht, und steht bei „weniger Bewegung" still. Wo keine Bewegung nötig ist, liegt derselbe Verlauf als Bild: /media/neu/korn (scripts/neu/korn.cjs).
 */
export default function Korn({ art = "blau", tempo = 1 }: { art?: keyof typeof KORN; tempo?: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current!, f: Farben = KORN[art], ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches; let uhr = 0, letzte = 0, t = 4;
    const malen = () => { if (grund(c, f, t % 15)) c.dataset.da = ""; };
    const mass = () => { const b = c.clientWidth, h = c.clientHeight; if (!b || !h) return; const d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1.1e6 / (b * h))); c.width = Math.round(b * d); c.height = Math.round(h * d); malen(); };
    const lauf = (jetzt: number) => { uhr = requestAnimationFrame(lauf); if (document.hidden || jetzt - letzte < 40) return; t += (Math.min(jetzt - letzte, 100) / 1000) * tempo; letzte = jetzt; malen(); };
    let r: ResizeObserver | null = null; // erst rechnen, wenn die Fläche in die Nähe kommt
    const weg = nahe(c, (da) => { cancelAnimationFrame(uhr); uhr = 0; if (!da) return; if (!r) { r = new ResizeObserver(mass); r.observe(c); } if (!ruhig) { letzte = performance.now(); uhr = requestAnimationFrame(lauf); } }, "160px");
    return () => { cancelAnimationFrame(uhr); r?.disconnect(); weg(); };
  }, [art, tempo]);
  return <canvas ref={cv} className={s.korn} data-art={art} aria-hidden />;
}
