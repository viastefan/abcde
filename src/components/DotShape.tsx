"use client";

/**
 * Schlüssel und Sprechblase aus Avens Punkten (Stefan, 17.12.2026), dieselben Formen wie in der
 * iPhone-App (`DotHouse.swift`): Kugel sammelt sich, die Form entsteht von unten, die Lichter
 * gehen blau an, dann wird wieder die Kugel daraus.
 */
import { useEffect, useRef } from "react";

export type ShapeId = "schluessel" | "chat";
type Dot = { x: number; y: number; z: number; edge: boolean; lit: number | null };
const STEP = 0.095, DEEP = 0.16, LOOP = 11;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };

const FORMS: Record<ShapeId, { x: number; top: number; bottom: number; keep: (x: number, y: number) => boolean; lamp: (x: number, y: number) => number | null }> = {
  schluessel: {
    x: 0.56, top: -1, bottom: 0.96,
    keep: (x, y) => {
      const r = Math.hypot(x, y + 0.5);
      if (r <= 0.46) return r >= 0.17;
      if (Math.abs(x) <= 0.11 && y > -0.5 && y <= 0.95) return true;
      return x > 0 && x <= 0.4 && ((y >= 0.38 && y <= 0.54) || (y >= 0.7 && y <= 0.86));
    },
    lamp: (x, y) => (Math.hypot(x, y + 0.5) <= 0.27 ? (Math.atan2(y + 0.5, x) / (2 * Math.PI) + 0.5) * 1.6 : x > 0.14 && y > 0.3 ? (y > 0.6 ? 2.2 : 1.9) : null),
  },
  chat: {
    x: 0.84, top: -0.7, bottom: 0.77,
    keep: (x, y) => Math.hypot(Math.max(0, Math.abs(x) - 0.5), Math.max(0, Math.abs(y + 0.15) - 0.21)) <= 0.34 || (y > 0.3 && y < 0.74 && x > -0.5 && x < -0.5 + (0.74 - y) * 0.95),
    lamp: (x, y) => { const k = [-0.42, 0, 0.42].findIndex((c) => Math.hypot(x - c, y + 0.14) <= 0.13); return k < 0 ? null : k * 0.45; },
  },
};
const cache = new Map<ShapeId, Dot[]>();
function dotsOf(id: ShapeId): Dot[] {
  const hit = cache.get(id);
  if (hit) return hit;
  const f = FORMS[id], out: Dot[] = [];
  for (let y = f.top; y <= f.bottom + 1e-6; y += STEP)
    for (let x = -f.x; x <= f.x + 1e-6; x += STEP) {
      if (!f.keep(x, y)) continue;
      out.push({ x, y, z: DEEP / 2, edge: false, lit: f.lamp(x, y) });
      if (!(f.keep(x - STEP, y) && f.keep(x + STEP, y) && f.keep(x, y - STEP) && f.keep(x, y + STEP))) for (const z of [0, -DEEP / 2]) out.push({ x, y, z, edge: true, lit: null });
    }
  cache.set(id, out);
  return out;
}

export default function DotShape({ shape, size = 104 }: { shape: ShapeId; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, g = cv?.getContext("2d");
    if (!cv || !g) return;
    const k = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.height = size * k;
    g.scale(k, k);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dots = dotsOf(shape), n = dots.length, t0 = performance.now();
    let raf = 0;
    const draw = (now: number) => {
      const t = still ? 7.5 : (now - t0) / 1000, c = t % LOOP;
      const dark = document.documentElement.classList.contains("dark");
      // Leise (17.12.2026, 16:47 Uhr): gedecktes Blau und Weiß, weniger Punkte, liegt eher im Grund.
      const ink = dark ? [150, 172, 222] : [118, 144, 198], off = dark ? [44, 58, 94] : [208, 216, 233], blue = dark ? [200, 226, 255] : [10, 96, 232];
      const yaw = 0.62 * Math.sin(t * 0.55 + 0.9), pitch = 0.2 + 0.05 * Math.sin(t * 0.8);
      const cw = Math.cos(yaw), sw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), R = size * 0.42;
      const dusk = 1 - ease((c - 9.2) / 0.4);
      g.clearRect(0, 0, size, size);
      for (let i = 0; i < n; i++) {
        const d = dots[i], seed = (i * 0.6180339887) % 1, up = (d.y + 1) / 2;
        const w = ease((c - 1.1 - (1 - up) - seed * 0.35) / 0.9) * (1 - ease((c - 9.4 - up * 0.5 - seed * 0.3) / 0.8));
        const by = 1 - ((i + 0.5) / n) * 2, br = Math.sqrt(1 - by * by), a = 2.399963 * i + t * 0.5, bx = Math.cos(a) * br, bz = Math.sin(a) * br;
        const s = 0.7 * (1 + 0.16 * Math.sin(bx * 1.9 + t) * Math.cos(by * 2.2 - t * 0.8));
        const px = bx * s + (d.x - bx * s) * w, py = by * s + (d.y - by * s) * w, pz = bz * s + (d.z - bz * s) * w;
        const x = px * cw + pz * sw, z1 = pz * cw - px * sw, y = py * cp + z1 * sp, z = z1 * cp - py * sp, q = 5 / (5 - z);
        const front = clamp((z / 0.7 + 1) / 2), born = t < 1 ? ease((t - seed * 0.4) / 0.6) : 1;
        g.globalAlpha = 0.78 * ((0.18 + 0.75 * front * front) * (1 - w) + (d.edge ? 0.5 : 1) * w) * born;
        const on = d.lit === null ? 0 : ease((c - 3.1 - d.lit) / 0.5) * dusk;
        const base = i % 3 ? ink : off, goal = d.lit === null ? ink : off.map((v, j) => v + (blue[j] - v) * on);
        g.fillStyle = `rgb(${base.map((v, j) => Math.round(v + (goal[j] - v) * w)).join(",")})`;
        g.beginPath();
        g.arc(size / 2 + x * R * q, size / 2 + y * R * q + (still ? 0 : Math.sin(t * 1.5) * size * 0.02), size * 0.0145 * q * (1 + 0.12 * on) * (w > 0.5 ? 1 : 0.6 + 0.4 * front), 0, 6.2832);
        g.fill();
      }
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [shape, size]);
  return <canvas ref={ref} aria-hidden style={{ width: size, height: size }} />;
}
