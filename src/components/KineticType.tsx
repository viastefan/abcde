"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Bewegte Schrift beim Laden (Stefan, 25.12.2026, Vorbild spacetypegenerator.com, „Cylinder"):
 * die Zeile läuft als Ring im Raum um das, was in der Mitte steht. Vorn kräftig, hinten gespiegelt
 * und leise, dazu wandert eine Welle durch die Buchstabenhöhe.
 *
 * Gezeichnet auf zwei Flächen (hinter und vor der Mitte) statt mit 3D-Ebenen je Buchstabe: so bleibt
 * die Schrift auf jedem Gerät scharf, und es läuft ein einziger Takt statt achtzig Ebenen.
 */
const KIPP = (17 * Math.PI) / 180; // Blick leicht von oben
const ROLL = (-7 * Math.PI) / 180; // Ring leicht schräg
const FERNE = 900; // Abstand des Auges (Perspektive)
const UMLAUF = 11; // Sekunden je Runde
const WELLE = 2.6; // Sekunden je Welle
const HUB = 0.75; // so viel höher wird ein Buchstabe im Wellenkamm

export default function KineticType({ text, repeat = 2, size = 21, children, className = "" }: { text: string; repeat?: number; size?: number; children?: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const hinten = useRef<HTMLCanvasElement>(null);
  const vorn = useRef<HTMLCanvasElement>(null);

  const zeichen = Array.from(`${text.toLocaleUpperCase("de")} · `.repeat(repeat));
  const n = zeichen.length;
  // Umfang = Zeichenzahl × mittlere Laufweite (Versalien, kräftig, leicht gesperrt)
  const radius = (n * size * 0.8) / (2 * Math.PI);
  const kante = Math.ceil(radius * 2 + size * 3.2);

  useEffect(() => {
    const el = box.current, ch = hinten.current, cv = vorn.current;
    if (!el || !ch || !cv) return;
    const a = ch.getContext("2d"), b = cv.getContext("2d");
    if (!a || !b) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    for (const c of [ch, cv]) { c.width = Math.round(kante * dpr); c.height = Math.round(kante * dpr); }
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cosK = Math.cos(KIPP), sinK = Math.sin(KIPP), cosR = Math.cos(ROLL), sinR = Math.sin(ROLL);
    const mitte = kante / 2;
    let stil = getComputedStyle(el);
    let bild = 0, raf = 0;
    /** Mitte jedes Zeichens als Anteil am Umfang: nach echter Breite verteilt, damit W und I gleich sauber stehen. */
    let ort: number[] = [];
    let schrift = "";
    const start = performance.now();

    const zeichne = (jetzt: number) => {
      const t = ruhig ? 0 : (jetzt - start) / 1000;
      if (bild++ % 30 === 0) stil = getComputedStyle(el);
      const font = `800 ${size}px ${stil.fontFamily}`;
      if (font !== schrift || bild % 30 === 1) {
        schrift = font;
        a.setTransform(1, 0, 0, 1, 0, 0);
        a.font = font;
        const breit = zeichen.map((z) => a.measureText(z).width + size * 0.16);
        const summe = breit.reduce((x, y) => x + y, 0);
        let lauf = 0;
        ort = breit.map((w) => { const m = (lauf + w / 2) / summe; lauf += w; return m; });
      }
      const dreh = -(t / UMLAUF) * Math.PI * 2;
      for (const g of [a, b]) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, ch.width, ch.height);
        g.font = font;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillStyle = stil.color;
      }
      for (let i = 0; i < n; i++) {
        if (zeichen[i] === " ") continue;
        const w = ort[i] * Math.PI * 2 + dreh;
        const sin = Math.sin(w), cos = Math.cos(w);
        const istVorn = cos > 0;
        const g = istVorn ? b : a;
        // Ort auf dem Ring, gekippt, dann perspektivisch
        const z = radius * cos * cosK;
        const p = FERNE / (FERNE - z);
        const x0 = radius * sin * p, y0 = radius * cos * sinK * p;
        // Achsen des Buchstabens: entlang des Rings und entlang der Zylinderachse
        const hoch = 1 + (ruhig ? 0 : HUB * (0.5 - 0.5 * Math.cos(((t / WELLE) + 2 * ort[i]) * Math.PI * 2)));
        const ax = cos * p, ay = -sin * sinK * p;
        const bx = 0, by = cosK * p * hoch;
        g.globalAlpha = istVorn ? Math.min(1, 0.35 + cos * 1.4) : 0.1 + 0.16 * -cos;
        g.setTransform(
          (ax * cosR - ay * sinR) * dpr, (ax * sinR + ay * cosR) * dpr,
          (bx * cosR - by * sinR) * dpr, (bx * sinR + by * cosR) * dpr,
          (mitte + x0 * cosR - y0 * sinR) * dpr, (mitte + x0 * sinR + y0 * cosR) * dpr,
        );
        g.fillText(zeichen[i], 0, 0);
      }
      if (!ruhig) raf = requestAnimationFrame(zeichne);
    };
    raf = requestAnimationFrame(zeichne);
    // Schrift kommt manchmal erst nach dem ersten Bild: bei ruhiger Darstellung dann einmal neu zeichnen
    if (ruhig) document.fonts?.ready.then(() => zeichne(performance.now())).catch(() => {});
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, repeat, size]);

  return (
    <div ref={box} className={`kt ${className}`} style={{ width: kante, height: kante }} role="status" aria-label={text}>
      <canvas ref={hinten} className="kt-fl" aria-hidden />
      <div className="kt-mitte" aria-hidden>{children}</div>
      <canvas ref={vorn} className="kt-fl" aria-hidden />
    </div>
  );
}
