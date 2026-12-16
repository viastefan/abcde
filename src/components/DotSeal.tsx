"use client";

/**
 * Iris wird zum Haken (Stefan, 15.12.2026): Die Punkte kreisen als Kugel,
 * dann fließen sie entlang der Linie in einen kräftigen, runden Haken (runde
 * Enden, runde Ecke, kein Ring darum). Danach atmet das Zeichen leise. Gleiche Rechnung wie
 * `DotSeal` in der iOS-App (ShiftEndOverlay.swift).
 */
import { useEffect, useRef } from "react";

const N = 620;
const GOLD = Math.PI * (3 - Math.sqrt(5));
const clamp = (v: number) => Math.min(1, Math.max(0, v));

type P = [number, number];
/** Haken in Einheiten des Radius: Linien in gleichem Abstand um die
 *  Mittellinie, so bleiben Enden und Ecke rund. `u`: Platz auf der Linie. */
function checkDots(): { x: number; y: number; u: number }[] {
  const A: P = [-0.62, 0.04], B: P = [-0.19, 0.47], C: P = [0.66, -0.48];
  const gap = 0.058;
  const l1 = Math.hypot(B[0] - A[0], B[1] - A[1]), l2 = Math.hypot(C[0] - B[0], C[1] - B[1]);
  const seg = (p: P, s: P, e: P, l: number) => {
    const k = clamp(((p[0] - s[0]) * (e[0] - s[0]) + (p[1] - s[1]) * (e[1] - s[1])) / (l * l));
    return [Math.hypot(p[0] - s[0] - (e[0] - s[0]) * k, p[1] - s[1] - (e[1] - s[1]) * k), k * l];
  };
  const near = (p: P) => {
    const m = seg(p, A, B, l1), n = seg(p, B, C, l2);
    return m[0] < n[0] ? { d: m[0], u: m[1] / (l1 + l2) } : { d: n[0], u: (l1 + n[1]) / (l1 + l2) };
  };
  const even = (line: P[], closed: boolean): P[] => {
    const pts = closed ? [...line, line[0]] : line;
    const at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = at[at.length - 1], n = Math.max(1, Math.round(total / gap));
    const out: P[] = [];
    let i = 1;
    for (let k = 0; k < (closed ? n : n + 1); k++) {
      const s = (total * k) / n;
      while (i < at.length - 1 && at[i] < s) i++;
      const q = at[i] > at[i - 1] ? (s - at[i - 1]) / (at[i] - at[i - 1]) : 0;
      out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * q, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * q]);
    }
    return out;
  };
  const w1 = Math.atan2(B[1] - A[1], B[0] - A[0]), w2 = Math.atan2(C[1] - B[1], C[0] - B[0]), h = Math.PI / 2;
  const all = even([A, B, C], false);
  for (let r = 1; r <= 3; r++) {
    const d = gap * r;
    const side = (s: P, e: P, w: number): P[] => Array.from({ length: 61 }, (_, i) => [s[0] + ((e[0] - s[0]) * i) / 60 + Math.cos(w) * d, s[1] + ((e[1] - s[1]) * i) / 60 + Math.sin(w) * d]);
    const arc = (p: P, from: number, to: number): P[] => Array.from({ length: 41 }, (_, i) => [p[0] + Math.cos(from + ((to - from) * i) / 40) * d, p[1] + Math.sin(from + ((to - from) * i) / 40) * d]);
    const way = [...side(A, B, w1 + h), ...arc(B, w1 + h, w2 + h), ...side(B, C, w2 + h), ...arc(C, w2 + h, w2 - h), ...side(C, B, w2 - h), ...arc(B, w2 - h, w1 - h), ...side(B, A, w1 - h), ...arc(A, w1 - h, w1 - h - Math.PI)];
    all.push(...even(way.filter((p) => near(p).d > d - 0.0005), true));
  }
  return all.map((p) => ({ x: p[0], y: p[1], u: near(p).u }));
}
const DOTS = checkDots();

export default function DotSeal({ size = 230, delay = 1.1 }: { size?: number; /** Sekunden als Kugel, bevor der Haken entsteht. */ delay?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.height = size * dpr;
    ctx.scale(dpr, dpr);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dark = document.documentElement.classList.contains("dark");
    const ink = dark ? [241, 236, 227] : [38, 35, 31];
    const haze = dark ? [104, 97, 87] : [184, 176, 163];
    const copper = dark ? [108, 168, 255] : [10, 96, 232];
    const R = size * 0.36;
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const t = still ? 9 : (now - t0) / 1000;
      ctx.clearRect(0, 0, size, size);
      const pulse = 1 + 0.07 * Math.sin(Math.PI * clamp((t - delay - 1.25) / 0.45)) + (t > delay + 1.8 ? 0.008 * Math.sin(t * 1.7) : 0);
      const spin = t * (1.1 + 1.6 * clamp(t / Math.max(0.1, delay)));
      for (let i = 0; i < N; i++) {
        // Kugel
        const y = 1 - (i / (N - 1)) * 2;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const a = GOLD * i + spin;
        const z = Math.sin(a) * r;
        const front = (z + 1) / 2;
        const born = clamp((t - (i % 23) * 0.012) / 0.5);
        const bx = Math.cos(a) * r * 0.82 * (2 - born), by = (y * 0.95 - z * 0.3) * 0.82 * (2 - born);
        // Ziel
        const { x: tx, y: ty, u } = DOTS[i % DOTS.length];
        const wait = 0.06 + u * 0.6;
        const raw = clamp((t - delay - wait) / 0.75);
        const k = 1 - Math.pow(1 - raw, 3);
        const swirl = Math.sin(Math.PI * raw) * 0.55;
        const mx = bx + (tx - bx) * k, my = by + (ty - by) * k;
        const x = (mx * Math.cos(swirl) - my * Math.sin(swirl)) * R * pulse;
        const yy = (mx * Math.sin(swirl) + my * Math.cos(swirl)) * R * pulse;
        const base = [0, 1, 2].map((c) => haze[c] + (ink[c] - haze[c]) * front);
        const tone = base.map((b, c) => Math.round(b + (copper[c] - b) * k));
        const alpha = ((0.25 + 0.7 * front) * (1 - k) + k) * born;
        const dia = ((1.3 + 1.5 * front) * (1 - k) + 4 * k) * (size / 230);
        ctx.fillStyle = `rgba(${tone[0]},${tone[1]},${tone[2]},${alpha})`;
        ctx.beginPath();
        ctx.arc(size / 2 + x, size / 2 + yy, dia / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Funken, wenn der Haken steht
      const s = (t - delay - 1.2) / 0.9;
      if (s > 0 && s < 1 && !still)
        for (let i = 0; i < 26; i++) {
          const p = DOTS[(i * 37) % DOTS.length];
          const a = Math.atan2(p.y, p.x) + ((i % 5) - 2) * 0.14;
          const go = (1 - Math.pow(1 - s, 3)) * (0.3 + (i % 4) * 0.1);
          ctx.fillStyle = `rgba(${(i % 4 ? copper : ink).join(",")},${(1 - s) * 0.9})`;
          ctx.beginPath();
          ctx.arc(size / 2 + (p.x + Math.cos(a) * go) * R, size / 2 + (p.y + Math.sin(a) * go) * R, (1.6 + (i % 3) * 0.6) * (1 - s * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size, delay]);
  return <canvas ref={ref} aria-hidden style={{ width: size, height: size }} />;
}
