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

/** Wort als Punkte (nur zur Begrüßung); Koordinaten in Pixeln um die Mitte. */
function wordPoints(word: string, width: number, count: number): { x: number; y: number }[] {
  const c = document.createElement("canvas");
  const s = 3;
  c.width = width * s;
  c.height = 90 * s;
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) return [];
  let px = 64;
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  do {
    x.font = `800 ${px * s}px ${font}`;
    px -= 2;
  } while (x.measureText(word).width > (width - 16) * s && px > 20);
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(word, c.width / 2, c.height / 2);
  const data = x.getImageData(0, 0, c.width, c.height).data;
  const step = 3 * s;
  const all: { x: number; y: number }[] = [];
  for (let j = 0; j < c.height; j += step)
    for (let i = 0; i < c.width; i += step) if (data[(j * c.width + i) * 4 + 3] > 130) all.push({ x: i / s - width / 2, y: j / s - 45 });
  if (!all.length) return [];
  return Array.from({ length: count }, (_, n) => all[(n * 7919) % all.length]);
}

export default function DotsIcon({ src, size = 96, grid = 30, intro, mono = false }: { src: string; size?: number; grid?: number; /** In Nellos Farbe statt bunt: leere Seiten und Kopfkarten. */ mono?: boolean; /** Wort, das die Punkte zuerst schreiben. */ intro?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const width = intro ? Math.max(size, 260) : size;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = width * dpr;
    cv.height = size * dpr;
    ctx.scale(dpr, dpr);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dark = document.documentElement.classList.contains("dark");
    const file = src;
    const ink = dark ? [238, 240, 246] : [23, 23, 23];
    /** Hell und Dunkel des Bildes bleiben, die Farbe ist Nellos Tinte (wie DotIcon in der iPhone-App). */
    const tone = (p: { r: number; g: number; b: number }) => {
      const l = (0.3 * p.r + 0.59 * p.g + 0.11 * p.b) / 255;
      // Leise: gedecktes Blau im Hellen, Eisblau im Dunkeln.
      return dark ? { r: 62 + 120 * l, g: 84 + 118 * l, b: 132 + 110 * l } : { r: 96 + 124 * l, g: 126 + 100 * l, b: 188 + 56 * l };
    };
    let raf = 0;
    let alive = true;
    void sample(file, grid).then(({ pts }) => {
      if (!alive) return;
      const word = intro && !reduced ? wordPoints(intro, width, pts.length) : [];
      const list: Pt[] = pts.map((p, n) => {
        const a = n * 2.399963;
        const rad = 0.18 + ((n * 7919) % 100) / 100 * 0.22;
        return { ...p, ...(mono ? tone(p) : {}), sx: 0.5 + Math.cos(a) * rad, sy: 0.5 + Math.sin(a) * rad, d: ((n * 104729) % 1000) / 1000 };
      });
      const dot = (size / grid) * (mono ? 0.36 : 0.42);
      const left = (width - size) / 2;
      const hold = word.length ? 2.1 : 0;
      const t0 = performance.now();
      const ease = (t: number) => 1 - Math.pow(1 - t, 3);
      const part = (t: number, d: number) => ease(Math.min(1, Math.max(0, (t - d * 0.45) / 0.85)));
      const frame = (now: number) => {
        const t = (now - t0) / 1000;
        ctx.clearRect(0, 0, width, size);
        list.forEach((p, n) => {
          const k = reduced ? 1 : part(t - hold, p.d);
          const breathe = reduced ? 0 : Math.sin(t * 1.6 + p.d * 6.28) * 0.006 * k;
          let fx = left + p.sx * size;
          let fy = p.sy * size;
          let lit = 0;
          if (word.length) {
            lit = part(t, p.d);
            fx += (width / 2 + word[n].x - fx) * lit;
            fy += (size / 2 + word[n].y - fy) * lit;
          }
          const x = fx + (left + p.x * size - fx) * k;
          const y = fy + (p.y * size - fy) * k + breathe * size;
          ctx.globalAlpha = (mono ? 0.8 : 1) * (0.35 + 0.65 * Math.max(k, lit));
          const mix = word.length ? 1 - k : 0;
          ctx.fillStyle = `rgb(${p.r + (ink[0] - p.r) * mix},${p.g + (ink[1] - p.g) * mix},${p.b + (ink[2] - p.b) * mix})`;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(word.length ? 1.2 * (1 - k) : 0, dot * (0.7 + 0.3 * k) * (word.length ? Math.max(k, 0.7) : 1)), 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
        if (!reduced) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [src, size, grid, intro, width, mono]);
  return <canvas ref={ref} aria-hidden style={{ width, height: size }} />;
}
