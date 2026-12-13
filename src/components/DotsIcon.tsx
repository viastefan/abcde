"use client";

/**
 * 3D-Icon aus Punkten (13.12.2026): ein Sidebar-Icon wird in ein Raster
 * aus Punkten zerlegt, jeder Punkt trägt die Farbe seines Pixels. Die
 * Punkte fliegen aus einer Kugel heran, setzen das Icon zusammen und
 * atmen danach ganz leise. So sieht man genau das Icon der Sidebar, in
 * seinen Farben, aber aus Punkten wie die Iris.
 */
import { useEffect, useRef } from "react";

type Pt = { x: number; y: number; r: number; g: number; b: number; sx: number; sy: number; d: number };

const cache = new Map<string, Promise<{ pts: Omit<Pt, "sx" | "sy" | "d">[] }>>();

function sample(src: string, grid: number) {
  const key = `${src}|${grid}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const p = new Promise<{ pts: Omit<Pt, "sx" | "sy" | "d">[] }>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = grid;
      c.height = grid;
      const x = c.getContext("2d", { willReadFrequently: true });
      if (!x) return resolve({ pts: [] });
      x.drawImage(img, 0, 0, grid, grid);
      const data = x.getImageData(0, 0, grid, grid).data;
      const pts: Omit<Pt, "sx" | "sy" | "d">[] = [];
      for (let j = 0; j < grid; j++)
        for (let i = 0; i < grid; i++) {
          const k = (j * grid + i) * 4;
          if (data[k + 3] < 140) continue;
          pts.push({ x: (i + 0.5) / grid, y: (j + 0.5) / grid, r: data[k], g: data[k + 1], b: data[k + 2] });
        }
      resolve({ pts });
    };
    img.onerror = () => resolve({ pts: [] });
    img.src = src;
  });
  cache.set(key, p);
  return p;
}

export default function DotsIcon({ src, size = 96, grid = 30 }: { src: string; size?: number; grid?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = size * dpr;
    cv.height = size * dpr;
    ctx.scale(dpr, dpr);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let alive = true;
    void sample(src, grid).then(({ pts }) => {
      if (!alive) return;
      const list: Pt[] = pts.map((p, n) => {
        const a = n * 2.399963;
        const rad = 0.18 + ((n * 7919) % 100) / 100 * 0.22;
        return { ...p, sx: 0.5 + Math.cos(a) * rad, sy: 0.5 + Math.sin(a) * rad, d: ((n * 104729) % 1000) / 1000 };
      });
      const dot = (size / grid) * 0.42;
      const t0 = performance.now();
      const ease = (t: number) => 1 - Math.pow(1 - t, 3);
      const frame = (now: number) => {
        const t = (now - t0) / 1000;
        ctx.clearRect(0, 0, size, size);
        for (const p of list) {
          const k = reduced ? 1 : ease(Math.min(1, Math.max(0, (t - p.d * 0.45) / 0.85)));
          const breathe = reduced ? 0 : Math.sin(t * 1.6 + p.d * 6.28) * 0.006 * k;
          const x = (p.sx + (p.x - p.sx) * k) * size;
          const y = (p.sy + (p.y - p.sy) * k + breathe) * size;
          ctx.globalAlpha = 0.35 + 0.65 * k;
          ctx.fillStyle = `rgb(${p.r},${p.g},${p.b})`;
          ctx.beginPath();
          ctx.arc(x, y, dot * (0.7 + 0.3 * k), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (!reduced) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [src, size, grid]);
  return <canvas ref={ref} aria-hidden style={{ width: size, height: size }} />;
}
