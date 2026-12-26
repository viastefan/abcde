"use client";

import { useEffect, useRef } from "react";

/**
 * IRIS — die Netz-Kugel aus Festag (AvenOrb.swift, NetIrisOrb).
 *
 * 1:1-Übersetzung des Original-Codes nach TypeScript/Canvas:
 * Mathematik, Parameter, Zustände und die spell-Funktion sind exakt
 * übernommen (Fibonacci-Gitter, Tiefenschärfe über Fokus/Blur,
 * Wellen/Atem, Drall beim Denken, Scheibe beim Zuhören, Stimmbänder
 * beim Sprechen, Bézier-Flug der Punkte beim Schreiben eines Wortes
 * inkl. LCG-verstreuter Zuordnung und Overshoot-Easing).
 * Einzige Abweichungen: die Sprache (Swift → TS), die Farben —
 * Stundellos neues Blau #0a1329 (vorne) und Violett #6b6560 (hinten)
 * statt der Festag-Tinte — und eine Sichtbarkeits-Anhebung der
 * Punkte (Stefan, 11.12.2026, 15:54 Uhr: „deutlich sichtbarer";
 * verschärft 15:58 Uhr: an der Begrüßung praktisch unsichtbar):
 * Alpha × 1,55 + 0,16 und Durchmesser × 1,30 + 0,30 NACH der
 * Original-Rechnung, damit die Kugel in beiden Modi kräftig steht.
 * Die Zeichenfläche clippt nicht (wie in SwiftUI): Das spell-Wort
 * darf über die Box hinauslaufen.
 */

export type IrisState =
  | "idle"
  | "calm"
  | "thinking"
  | "analyzing"
  | "reasoning"
  | "generating"
  | "speaking"
  | "listening"
  | "complete";

interface IrisParams {
  spread: number;
  speed: number;
  bright: number;
  scale: number;
  sharp: number;
  pulse: number;
}

/** IrisState.target — Originalwerte aus AvenOrb.swift. */
const TARGETS: Record<IrisState, IrisParams> = {
  idle: { spread: 0.12, speed: 0.16, bright: 0.78, scale: 0.94, sharp: 0.3, pulse: 0.0 },
  // Kopf der KI-Seite (Stefan, 20.12.2026): noch ruhiger als idle — sehr langsame Drehung,
  // sanfter Atem; dazu wellt in drawDots eine gestaffelte Puls-Welle über die Punkte.
  calm: { spread: 0.1, speed: 0.1, bright: 0.85, scale: 0.97, sharp: 0.35, pulse: 0.05 },
  thinking: { spread: 0.2, speed: 0.34, bright: 0.92, scale: 1.0, sharp: 0.3, pulse: 0.04 },
  analyzing: { spread: 0.19, speed: 0.8, bright: 0.82, scale: 0.94, sharp: 0.55, pulse: 0.03 },
  reasoning: { spread: 0.27, speed: 1.1, bright: 1.0, scale: 0.98, sharp: 0.9, pulse: 0.09 },
  generating: { spread: 0.15, speed: 0.5, bright: 0.9, scale: 1.0, sharp: 0.6, pulse: 0.03 },
  speaking: { spread: 0.16, speed: 0.6, bright: 0.8, scale: 1.0, sharp: 0.5, pulse: 0.0 },
  listening: { spread: 0.18, speed: 0.45, bright: 0.72, scale: 0.98, sharp: 0.45, pulse: 0.05 },
  complete: { spread: 0.12, speed: 0.18, bright: 0.74, scale: 0.94, sharp: 0.3, pulse: 0.0 },
};

/** IrisSim — laufende Werte, gleiten weich zum Ziel (Original-Logik). */
class IrisSim {
  word: string | null = null;
  shown: string | null = null;
  spellStart = -100;
  flat = 0;
  twist = 0;
  spellEnd = -100;
  p: IrisParams = { ...TARGETS.idle };
  phase = 0;
  last = 0;
  level = 0;
  prevState: IrisState = "idle";
  burstAt = -100;
  blastAt = -100;
  blastSeen = 0;

  smooth(raw: number, now: number): number {
    const dt = this.last === 0 ? 0.016 : Math.min(0.1, now - this.last);
    this.level += (raw - this.level) * (1 - Math.exp(-dt * (raw > this.level ? 14 : 4.5)));
    return this.level;
  }

  step(to: IrisParams, now: number): void {
    const dt = this.last === 0 ? 0.016 : Math.min(0.1, now - this.last);
    this.last = now;
    const k = 1 - Math.exp(-dt * 2.0);
    this.p.spread += (to.spread - this.p.spread) * k;
    this.p.speed += (to.speed - this.p.speed) * k;
    this.p.bright += (to.bright - this.p.bright) * k;
    this.p.scale += (to.scale - this.p.scale) * k;
    this.p.sharp += (to.sharp - this.p.sharp) * k;
    this.p.pulse += (to.pulse - this.p.pulse) * k;
    // RUHE-Regel (Stefan, 23:45 Uhr): Die Kugel läuft IMMER ruhig in
    // einer Dauerschleife — die Phasen-Drehung ist global auf gut die
    // Hälfte gedrosselt, alle Zustände gleiten sanft.
    this.phase += dt * this.p.speed * 0.55;
  }
}

/** Fibonacci-Gitter, je Anzahl einmal gerechnet (Original: lattice). */
const lattices = new Map<number, [number, number, number][]>();
function lattice(n: number): [number, number, number][] {
  const hit = lattices.get(n);
  if (hit) return hit;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const out: [number, number, number][] = [];
  for (let k = 0; k < n; k++) {
    const y = 1 - (k / Math.max(1, n - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * k;
    out.push([Math.cos(th) * r, y, Math.sin(th) * r]);
  }
  lattices.set(n, out);
  return out;
}

/* ── Verformungen (13.12.2026, „viel mehr und bessere Verformungen,
   auflösen in Punkte, wieder zusammensetzen“) ─────────────────────────
   Die Kugel wandert durch Formen und kehrt immer zur Kugel zurück:
   Staub (löst sich in eine schwebende Punktwolke auf), Ring, Lappen,
   Doppelhelix, Spiralscheibe. Jeder Punkt startet leicht versetzt, so
   fließt die Form statt umzuschalten. Beim Denken schneller und öfter,
   in Ruhe selten und langsam; „complete“ zerstäubt einmal kurz. */
type Shape = "dust" | "torus" | "lobes" | "helix" | "disk";
const THINK_SEQ: Shape[] = ["dust", "torus", "lobes", "helix", "dust", "disk"];
const IDLE_SEQ: Shape[] = ["lobes", "dust", "disk", "torus", "helix"];

const smooth01 = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

/** Welche Form gerade, und wie weit (0 = Kugel, 1 = ganz die Form). */
function morphAt(t: number, thinking: boolean): { shape: Shape; w: number } {
  const hold = thinking ? 1.3 : 9;
  const go = thinking ? 1.15 : 1.6;
  const stay = thinking ? 1.5 : 2.6;
  const cycle = hold + go + stay + go;
  const seq = thinking ? THINK_SEQ : IDLE_SEQ;
  const n = Math.floor(t / cycle);
  const shape = seq[((n % seq.length) + seq.length) % seq.length];
  const u = t - n * cycle;
  let w = 0;
  if (u < hold) w = 0;
  else if (u < hold + go) w = smooth01((u - hold) / go);
  else if (u < hold + go + stay) w = 1;
  else w = 1 - smooth01((u - hold - go - stay) / go);
  return { shape, w };
}

const frac = (v: number) => v - Math.floor(v);

/** Zielpunkt der Form im Einheits-Raum (vor Drehung und Radius). */
function shapeVec(shape: Shape, p: [number, number, number], i: number, t: number): [number, number, number] {
  const h1 = frac(Math.sin(i * 12.9898) * 43758.5453);
  const h2 = frac(Math.sin(i * 78.233 + 1.7) * 24634.6345);
  const h3 = frac(Math.sin(i * 37.719 + 4.1) * 15731.7431);
  const th = Math.atan2(p[2], p[0]);
  const ph = Math.asin(Math.max(-1, Math.min(1, p[1])));
  switch (shape) {
    case "dust": {
      // Auflösen: jeder Punkt treibt auf eigener Bahn nach außen und schwebt.
      const dx = h1 * 2 - 1, dy = h2 * 2 - 1, dz = h3 * 2 - 1;
      const dl = Math.hypot(dx, dy, dz) + 0.001;
      const out = 1.18 + 0.62 * h2;
      const drift = 0.09;
      return [
        p[0] * out + (dx / dl) * 0.55 * h3 + drift * Math.sin(t * 0.7 + h1 * 6.3),
        Math.max(-1.35, Math.min(1.35, p[1] * out * 0.92 + (dy / dl) * 0.45 * h1 + drift * Math.cos(t * 0.6 + h2 * 6.3))),
        p[2] * out + (dz / dl) * 0.55 * h2 + drift * Math.sin(t * 0.5 + h3 * 6.3),
      ];
    }
    case "torus": {
      const R = 0.8, rr = 0.3;
      const a = ph * 2 + Math.PI;
      return [(R + rr * Math.cos(a)) * Math.cos(th), rr * Math.sin(a) * 0.95, (R + rr * Math.cos(a)) * Math.sin(th)];
    }
    case "lobes": {
      const k = 1 + 0.36 * Math.sin(3 * th + t * 0.6) * Math.cos(2 * ph) + 0.12 * Math.sin(5 * ph - t * 0.4);
      return [p[0] * k, p[1] * k, p[2] * k];
    }
    case "helix": {
      const strand = h1 < 0.5 ? 0 : Math.PI;
      const a = p[1] * 3.4 + t * 0.9 + strand;
      const rad = 0.52 + 0.07 * (h2 - 0.5);
      return [Math.cos(a) * rad + (h3 - 0.5) * 0.06, p[1] * 1.12, Math.sin(a) * rad + (h2 - 0.5) * 0.06];
    }
    case "disk": {
      const rr = Math.sqrt(h2) * 1.22;
      const ang = th + rr * 2.6 + t * 0.28;
      return [Math.cos(ang) * rr, (h1 - 0.5) * 0.14 * (1.3 - rr), Math.sin(ang) * rr];
    }
  }
}

type Goal = { x: number; y: number; z: number };
const spellings = new Map<string, Goal[]>();

/**
 * Wort-Ziele (Original: targets) — das Wort wird gerastert und im
 * dichtesten Raster abgetastet, das mit `count` Punkten auskommt;
 * Zuordnung per LCG (UInt64-Arithmetik via BigInt) verstreut.
 * Web-Abweichung nur in der Raster-Quelle: Offscreen-Canvas statt
 * CGContext; Schrift = die App-Schrift (600) statt FG Semibold.
 */
function targets(word: string, count: number, size: number): Goal[] {
  const key = `${word}|${count}|${Math.trunc(size)}`;
  const hit = spellings.get(key);
  if (hit) return hit;
  const fs = size * 0.86;
  let out: Goal[] = [];
  if (word.startsWith("icon:")) {
    out = shapeTargets(word.slice(5), count, size);
    spellings.set(key, out);
    return out;
  }
  try {
    const off = document.createElement("canvas");
    const mctx = off.getContext("2d");
    if (!mctx) {
      spellings.set(key, out);
      return out;
    }
    const font = `600 ${fs * 2}px "Manrope", system-ui, sans-serif`;
    mctx.font = font;
    try {
      (mctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-fs * 0.03 * 2}px`;
    } catch {
      /* letterSpacing nicht überall verfügbar — Kern bleibt unverändert */
    }
    const metrics = mctx.measureText(word);
    const widthPts = metrics.width / 2;
    const heightPts =
      (metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent) / 2 || fs * 1.2;
    const w = Math.max(4, Math.ceil(widthPts) * 2 + 8);
    const h = Math.max(4, Math.ceil(heightPts) * 2 + 8);
    off.width = w;
    off.height = h;
    const ctx = off.getContext("2d");
    if (!ctx) {
      spellings.set(key, out);
      return out;
    }
    ctx.font = font;
    try {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-fs * 0.03 * 2}px`;
    } catch {
      /* s. o. */
    }
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "top";
    ctx.fillText(word, 4, 4);
    const img = ctx.getImageData(0, 0, w, h).data;
    let list: [number, number][] = [];
    let g = 1.6;
    while (g < 14) {
      list = [];
      for (let y = 0; y < h; y += g) {
        for (let x = 0; x < w; x += g) {
          if (img[(Math.trunc(y) * w + Math.trunc(x)) * 4 + 3] > 140) list.push([x, y]);
        }
      }
      if (list.length <= count) break;
      g += 0.12;
    }
    if (list.length > 0) {
      const MASK = (1n << 64n) - 1n;
      let seed = 0x9e3779b97f4a7c15n;
      const order = Array.from({ length: list.length }, (_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        seed = (seed * 6364136223846793005n + 1442695040888963407n) & MASK;
        const j = Number((seed >> 33n) % BigInt(i + 1));
        const tmp = order[i];
        order[i] = order[j];
        order[j] = tmp;
      }
      let lo = Infinity;
      let hi = -Infinity;
      for (const q of list) {
        if (q[0] < lo) lo = q[0];
        if (q[0] > hi) hi = q[0];
      }
      out = [];
      for (let i = 0; i < count; i++) {
        const q = list[order[i % list.length]];
        out.push({
          x: (q[0] - w / 2) / 2,
          y: (q[1] - h / 2) / 2,
          z: (q[0] - lo) / Math.max(1, hi - lo),
        });
      }
    }
  } catch {
    out = [];
  }
  out = fitGoals(out, size);
  spellings.set(key, out);
  return out;
}

/** Lange Wörter passen sich in die Breite ein (nie über ~2,2 × Größe). */
function fitGoals(list: Goal[], size: number): Goal[] {
  let m = 0;
  for (const g of list) m = Math.max(m, Math.abs(g.x));
  const max = size * 1.1;
  if (m <= max || m === 0) return list;
  const k = max / m;
  return list.map((g) => ({ x: g.x * k, y: g.y * k, z: g.z }));
}

/**
 * Formen statt Wörter (Stefan, 13.12.2026): „icon:<name>" lässt die Iris
 * zu einem Zeichen werden — Uhr, Haken, Ring, eine kleine App-Oberfläche …
 * Pfade im 24er-Raster, gefüllt und gestrichen, dann wie ein Wort abgetastet.
 */
const SHAPES: Record<string, { stroke?: string; fill?: string }> = {
  /* Das S von Stundello (aus dem Logo nachgezeichnet, 25.12.2026) für den Auftakt. */
  s: { fill: "M16.65 2.49L15.19 2.00L14.08 2.00L11.65 2.62L10.12 3.25L7.07 4.92L6.03 5.68L5.06 6.86L4.50 8.25L4.43 9.64L4.71 10.68L5.40 11.86L6.51 12.83L7.62 13.32L8.81 13.53L10.96 13.46L9.29 14.08L6.79 14.78L5.89 15.33L4.92 16.44L4.43 17.83L4.57 19.22L5.26 20.54L6.24 21.38L7.56 21.86L9.15 21.93L10.68 21.65L12.35 21.10L14.15 20.33L16.51 19.08L18.11 17.90L19.01 16.72L19.43 15.54L19.50 14.08L19.29 13.18L18.94 12.49L18.25 11.65L17.14 10.89L15.54 10.19L13.94 9.85L12.00 9.78L12.14 9.64L15.61 8.94L16.44 8.67L17.28 8.18L18.04 7.35L18.32 6.79L18.53 5.89L18.39 4.64L17.83 3.53L17.42 3.04Z" },
  pin: { fill: "M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 4a3 3 0 1 1 0 6a3 3 0 0 1 0-6z" },
  check: { stroke: "M4 12.5l5 5L20 6.5" },
  clock: { stroke: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7v5l3.5 2" },
  ring: { stroke: "M12 3a9 9 0 1 1-8.5 6" },
  list: { stroke: "M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5" },
  star: { fill: "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z" },
  chat: { stroke: "M4 5h16v11H9l-5 4z" },
  team: { fill: "M8 4a3.5 3.5 0 1 1 0 7a3.5 3.5 0 0 1 0-7zM16.5 6a3 3 0 1 1 0 6a3 3 0 0 1 0-6zM1.5 20c0-4 3-6.5 6.5-6.5s6.5 2.5 6.5 6.5zM15.5 20c0-2.3-.6-4.2-1.8-5.5c.9-.6 1.8-.9 2.8-.9c3 0 5.5 2.2 5.5 6.4z" },
  ui: { stroke: "M7 2.5h10a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM8.5 7h7M8.5 10.5h4.5M8.5 14.5h7M8.5 18h3" },
  camera: { stroke: "M3 8h4l2-2.5h6L17 8h4v11H3zM12 10.5a3 3 0 1 0 0 6a3 3 0 0 0 0-6z" },
  bolt: { fill: "M13 2L4 14h7l-1 8 9-12h-7z" },
  calendar: { stroke: "M4 5.5h16v14.5H4zM4 10h16M8.5 3v4M15.5 3v4" },
  // Putzzeug für das Website-Logo (Stefan, 16.12.2026): Wischmopp, Lappen, Besen, Sprühflasche.
  mop: { stroke: "M12 2.5v11M6 14h12l1.6 7.5H4.4zM9 14.5v6.5M12 14.5v6.5M15 14.5v6.5" },
  cloth: { stroke: "M3.5 7c3-2.2 5 2.2 8.5 0s5.5 2.2 8.5 0v11c-3 2.2-5-2.2-8.5 0s-5.5-2.2-8.5 0zM8 11.2h8M8 14.6h5.5" },
  broom: { stroke: "M18 2.5l-6.5 10.5M6.5 14l9-3.2 2.8 7-9.6 3.4zM9.4 19.2l-1.2 2.6M12.6 18l-.9 2.9M15.6 17l-.5 2.4" },
  hand: { stroke: "M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" },
  spray: { stroke: "M8.5 10h7v11h-7zM10 6.5h4V10M14 7l5-1.6M19.5 9.2h1.4M19.5 12h1.4" },
};

function shapeTargets(name: string, count: number, size: number): Goal[] {
  const shape = SHAPES[name];
  if (!shape) return [];
  try {
    const px = Math.max(48, Math.round(size * 2.1));
    const off = document.createElement("canvas");
    off.width = px;
    off.height = px;
    const ctx = off.getContext("2d");
    if (!ctx || typeof Path2D === "undefined") return [];
    const k = px / 24;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#fff";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.6;
    if (shape.fill) ctx.fill(new Path2D(shape.fill), "evenodd");
    if (shape.stroke) ctx.stroke(new Path2D(shape.stroke));
    const img = ctx.getImageData(0, 0, px, px).data;
    let list: [number, number][] = [];
    let g = 1.2;
    while (g < 20) {
      list = [];
      for (let y = 0; y < px; y += g) {
        for (let x = 0; x < px; x += g) {
          if (img[(Math.trunc(y) * px + Math.trunc(x)) * 4 + 3] > 140) list.push([x, y]);
        }
      }
      if (list.length <= count) break;
      g += 0.12;
    }
    if (!list.length) return [];
    const scale = (size * 1.05) / px;
    const out: Goal[] = [];
    for (let i = 0; i < count; i++) {
      // gleichmäßig verteilt statt zufällig: jede Form bleibt vollständig
      const q = list[Math.floor((i * list.length) / count) % list.length];
      out.push({ x: (q[0] - px / 2) * scale, y: (q[1] - px / 2) * scale, z: q[1] / px });
    }
    return out;
  } catch {
    return [];
  }
}

export type IrisTone = "blau" | "violett" | "weiss" | "grau" | "farben";
/** [vorne, hinten] als RGB — Stundello-Blau/Violett statt Festag-Tinte. */
const TONES: Record<Exclude<IrisTone, "grau" | "farben">, [[number, number, number], [number, number, number]]> = {
  blau: [
    [93, 122, 152],
    [140, 200, 255],
  ],
  violett: [
    [93, 122, 152],
    [140, 200, 255],
  ],
  weiss: [
    [255, 255, 255],
    [222, 228, 242],
  ],
};

/**
 * Ruheton (17.12.2026): Navy vorne, Eisblau hinten, im Dunkeln umgekehrt. [vorne, hinten] je Modus.
 */
const GRAU: Record<"hell" | "dunkel", [[number, number, number], [number, number, number]]> = {
  hell: [
    [93, 122, 152],
    [140, 200, 255],
  ],
  dunkel: [
    [232, 243, 255],
    [84, 138, 220],
  ],
};

/**
 * LADE-FARBEN (Stefan, 13.12.2026, 09:30 Uhr): Lade-Punkte tragen
 * IMMER unterschiedliche Farben — nie mehr einfarbig grau. Die Palette
 * kommt aus der Farbwelt der App (Field-Mint, Primär-Grün, Logo-
 * Gelbgrün, Sekundär-Violett), ruhig gebrochen: hinten stark Richtung
 * Neutral pastelliert, vorne satter. Jeder Punkt behält SEINE Farbe
 * (stabiler Hash aus seiner Gitter-Position — kein Flackern, kein
 * Regenbogen-Wechsel), die Tiefe stuft nur die Sättigung. Gilt nur
 * für Lade-/Arbeits-Zustände (Ton „farben"); Ruhe, Kopf-Iris und
 * Erfolgs-Momente bleiben grau wie bisher.
 */
const FARBEN: [number, number, number][] = [
  [0, 87, 214], // Markenblau
  [0, 20, 92], // Navy
  [0, 160, 220], // Cyan
  [31, 139, 255], // Hellblau
];

/**
 * PERSÖNLICHE LADE-FARBEN (Stefan, 13.12.2026, 10:02 Uhr): „Lade-
 * Punkte nehmen irgendwann dann, wenn Profilbild drin ist, auch die
 * Farbe davon — kann auch gemixt sein." Hat die angemeldete Person
 * ein echtes Profilbild, stammen die Lade-Farben aus DIESEM Bild
 * (dominante + lebendigste Farbe, Extraktion in RoleHalo.tsx) —
 * gemischt mit der App-Palette oben, damit es immer stimmig und
 * dezent bleibt: Foto-Farben werden per HSL-Klemme ruhig gebrochen
 * (Sättigung/Helligkeit begrenzt, keine schrillen Foto-Farben 1:1).
 * Ohne Foto liefert die Sync die Avatar-Farbgebung (Initialen), sonst
 * bleibt die App-Palette der Fallback. Die Shell (AppShell) setzt die
 * Palette über FarbenPersonSync (RoleHalo.tsx); ohne Sync gilt FARBEN.
 */
let farbenPalette: [number, number, number][] = FARBEN;
let farbenPaletteId = 0;

/** Persönliche Palette setzen (null = zurück auf die App-Palette). */
export function setFarbenPalette(palette: [number, number, number][] | null) {
  void palette; // Seit 17.12.2026 trägt Nello überall dieselben Markentöne, nie die Farben eines Fotos.
  farbenPalette = FARBEN;
  farbenPaletteId += 1;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const mx = Math.max(rn, gn, bn), mn = Math.min(rn, gn, bn);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = 0;
  if (mx === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (mx === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h, s, l];
}

function hslToRgb([h, s, l]: [number, number, number]): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const chan = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [Math.round(chan(h + 1 / 3) * 255), Math.round(chan(h) * 255), Math.round(chan(h - 1 / 3) * 255)];
}

/** Foto-Farbe ruhig brechen: Sättigung/Helligkeit in den ruhigen Bereich klemmen. */
function toneColor(rgb: [number, number, number]): [number, number, number] {
  const [h, s, l] = rgbToHsl(rgb);
  const sc = Math.max(0.3, Math.min(0.66, s));
  const lc = Math.max(0.38, Math.min(0.6, l));
  return hslToRgb([h, sc, lc]);
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

/**
 * Aus den zwei Personen-Farben (Foto bzw. Avatar) die Lade-Palette
 * bauen: die zwei gebrochenen Bild-Farben pur, dazu Mischungen mit
 * der App-Palette (Mint, Gelbgrün, Violett) und eine Mischung der
 * beiden Bild-Farben — so bleibt die persönliche Note sichtbar und
 * das Ganze trotzdem ruhig und marken-stimmig.
 */
export function buildPersonFarbenPalette(baseHex: string, secondHex: string): [number, number, number][] {
  const base = toneColor(hexToRgb(baseHex));
  const second = toneColor(hexToRgb(secondHex));
  return [
    base,
    second,
    toneColor(mixRgb(base, FARBEN[0], 0.45)),
    toneColor(mixRgb(second, FARBEN[2], 0.45)),
    toneColor(mixRgb(base, FARBEN[3], 0.4)),
    toneColor(mixRgb(base, second, 0.5)),
  ];
}

/** Frische Farben für Putzzeug-Formen aus Punkten (Logo oben links). */
const FORM_FARBEN: [number, number, number][] = [
  [31, 107, 255],
  [0, 168, 150],
  [92, 150, 255],
  [236, 84, 100],
  [132, 92, 235],
];
const colorCache = new Map<string, string>();
function dotColor(tone: IrisTone, front: number, alpha: number, dark = false, seed = 0): string {
  const fq = Math.round(front * 24);
  const aq = Math.round(Math.min(1, alpha) * 24);
  if (tone === "farben") {
    const idx = Math.abs(Math.trunc(seed)) % farbenPalette.length;
    const key = `farben${farbenPaletteId}:${idx}|${dark ? "d" : "l"}|${fq}|${aq}`;
    const hitF = colorCache.get(key);
    if (hitF) return hitF;
    const base = farbenPalette[idx];
    const nb: [number, number, number] = dark ? [74, 88, 124] : [206, 212, 224];
    const mix = (c: [number, number, number], t: [number, number, number], k: number): [number, number, number] => [
      Math.round(c[0] + (t[0] - c[0]) * k),
      Math.round(c[1] + (t[1] - c[1]) * k),
      Math.round(c[2] + (t[2] - c[2]) * k),
    ];
    const b = mix(base, nb, dark ? 0.4 : 0.45);
    const f = dark ? mix(base, [255, 255, 255], 0.45) : base;
    const t = fq / 24;
    const s = `rgba(${Math.round(b[0] + (f[0] - b[0]) * t)},${Math.round(b[1] + (f[1] - b[1]) * t)},${Math.round(b[2] + (f[2] - b[2]) * t)},${(aq / 24).toFixed(3)})`;
    colorCache.set(key, s);
    return s;
  }
  // Company-Theme (17.12.2026): vorn tiefes Indigo, hinten Kupfer — wie das Produktfoto.
  const co = (tone === "grau" || tone === "blau") && typeof document !== "undefined" && document.documentElement.classList.contains("company");
  const key = `${tone}|${co ? "c" : dark ? "d" : "l"}|${fq}|${aq}`;
  const hit = colorCache.get(key);
  if (hit) return hit;
  // Blau im Dunkeln (13.12.2026): Kornblume statt Königsblau, sonst
  // versinken die Punkte im warmen Dunkel.
  const [f, b] =
    co
      ? ([[43, 53, 133], [222, 142, 100]] as [[number, number, number], [number, number, number]])
      : tone === "grau"
      ? GRAU[dark ? "dunkel" : "hell"]
      : tone === "blau" && dark
        ? ([[232, 243, 255], [84, 138, 220]] as [[number, number, number], [number, number, number]])
        : TONES[tone];
  const t = fq / 24;
  const r = Math.round(b[0] + (f[0] - b[0]) * t);
  const g = Math.round(b[1] + (f[1] - b[1]) * t);
  const bl = Math.round(b[2] + (f[2] - b[2]) * t);
  const s = `rgba(${r},${g},${bl},${(aq / 24).toFixed(3)})`;
  colorCache.set(key, s);
  return s;
}

export default function Iris({
  state = "idle",
  size = 34,
  level = 0,
  spell = null,
  calm = false,
  tone = "grau",
  className = "",
  mini = false,
  mono = false,
  flow = false,
  blast,
  still = false,
  auftakt = false,
}: {
  state?: IrisState;
  size?: number;
  /** Stimmpegel 0..1 (nur bei speaking/listening wirksam). */
  level?: number;
  /** Wort, das die Punkte schreiben (z. B. „Los"); null holt sie zurück. */
  spell?: string | null;
  calm?: boolean;
  tone?: IrisTone;
  className?: string;
  /** Kopf-Iris neben dem Profilbild (Stefan, 13.12.2026, „wie bei Muse"):
   *  klein, feine Punkte, organisch verformt statt runder Kugel. */
  mini?: boolean;
  /** Formen aus Punkten nicht bunt färben, sondern im gewählten Ton lassen. */
  mono?: boolean;
  /** Laden: stärker verformt, fließt weich und dreht langsam (wie das Startbild am iPhone). */
  flow?: boolean;
  /** Zähler: bei jeder Erhöhung platzt die Kugel auseinander und setzt sich wieder zusammen (kräftiger als „complete"). */
  blast?: number;
  /** Immer ruhig: ein Standbild ohne jede Bewegung (Stefan, 18.12.2026: Logo im Header nie animieren). */
  still?: boolean;
  /** Auftakt (Stefan, 25.12.2026): die Punkte bilden zuerst das S von Stundello und schweben dann in die Kugel. */
  auftakt?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const simRef = useRef<IrisSim | null>(null);
  if (!simRef.current) simRef.current = new IrisSim();
  const propsRef = useRef({ state, level, spell, tone, size, mini, flow, calm, mono, blast, auftakt });
  propsRef.current = { state, level, spell, tone, size, mini, flow, calm, mono, blast, auftakt };
  const auftaktAb = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const onSite = Boolean(wrap?.closest(".site-scope"));
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const sim = simRef.current!;
    const reduced = still || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = size * 3.4;
    // Mit Zähler „blast" braucht die Fläche Platz nach allen Seiten, damit die Punkte nicht abgeschnitten werden.
    const ch = propsRef.current.blast !== undefined ? size * 3.4 : size * 1.5;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);

    let raf = 0;
    let visible = true;
    let pageVisible = !document.hidden;

    // Zeiger-Gefühl aus der Festag-Iris (IrisOrb, Web): die Kugel neigt
    // sich zum Zeiger, Punkte weichen ihm aus, ab 60 px lässt sie sich
    // mit Schwung drehen. Bei „Bewegung reduzieren“ bleibt sie still.
    let tiltX = 0, tiltY = 0, hov = 0, mx = 0, my = 0, hover = false;
    let spinYaw = 0, spinV = 0, spinPitch = 0, lastNow = 0;
    let drag: { x: number; y: number; t: number } | null = null;
    const canDrag = size >= 60;
    const local = (e: PointerEvent) => {
      const b = wrap.getBoundingClientRect();
      return [e.clientX - b.left - b.width / 2 + cw / 2, e.clientY - b.top - b.height / 2 + ch / 2];
    };
    const onMove = (e: PointerEvent) => {
      const [x, y] = local(e);
      mx = x; my = y;
      if (e.pointerType === "mouse") hover = true;
      if (!drag) return;
      const now = performance.now() / 1000;
      const dx = x - drag.x, dtp = Math.max(1 / 240, now - drag.t);
      spinYaw += dx * 0.012;
      spinV = spinV * 0.5 + ((dx * 0.012) / dtp) * 0.5;
      spinPitch = Math.max(-0.6, Math.min(0.8, spinPitch + (y - drag.y) * 0.006));
      drag = { x, y, t: now };
    };
    const onDown = (e: PointerEvent) => {
      if (!canDrag) return;
      wrap.setPointerCapture?.(e.pointerId);
      const [x, y] = local(e);
      drag = { x, y, t: performance.now() / 1000 };
      hover = true;
    };
    const onUp = () => { drag = null; };
    const onLeave = () => { hover = false; };
    if (!reduced) {
      wrap.addEventListener("pointermove", onMove);
      wrap.addEventListener("pointerdown", onDown);
      wrap.addEventListener("pointerup", onUp);
      wrap.addEventListener("pointercancel", onUp);
      wrap.addEventListener("pointerleave", onLeave);
    }

    const draw = (now: number) => {
      const { state: st, level: lv0, spell: sp0, tone: tn0 } = propsRef.current;
      let sp = sp0;
      if (!sp && propsRef.current.auftakt) {
        if (!auftaktAb.current) {
          const r = canvas.getBoundingClientRect();
          if (r.bottom > 0 && r.top < window.innerHeight) auftaktAb.current = performance.now();
        }
        if (!auftaktAb.current || performance.now() - auftaktAb.current < 1700) sp = "icon:s";
      }
      // Wörter und Formen aus Punkten sind immer farbig (13.12.2026):
      // die persönliche Palette aus dem Profilbild statt Grau.
      const tn: IrisTone = sp && tn0 === "grau" && !propsRef.current.mini && !propsRef.current.mono ? "farben" : tn0;
      let target: IrisParams = { ...TARGETS[st] };
      const voiced = st === "speaking" || st === "listening";
      const lv = sim.smooth(voiced ? lv0 : 0, now);
      if (voiced) {
        target.scale += 0.1 * lv;
        target.pulse += 0.05 * lv;
      }
      sim.step(target, now);
      const thinks =
        st === "thinking" || st === "analyzing" || st === "reasoning" || st === "generating";
      sim.flat += ((st === "listening" ? 1 : 0) - sim.flat) * 0.02;
      sim.twist += ((thinks ? 1 : 0) - sim.twist) * 0.018;
      if (st !== sim.prevState) {
        if (st === "complete") sim.burstAt = now;
        sim.prevState = st;
      }
      const bl = propsRef.current.blast ?? 0;
      if (bl !== sim.blastSeen) {
        if (bl > sim.blastSeen) sim.blastAt = now;
        sim.blastSeen = bl;
      }
      if (sp !== sim.word) {
        if (sp) {
          sim.shown = sp;
          sim.spellStart = now;
        } else {
          sim.spellEnd = now;
        }
        sim.word = sp;
      }
      drawDots(ctx, cw / 2, ch / 2, now, lv, tn, document.documentElement.classList.contains("dark"));
    };

    /** drawDots — 1:1 aus dem Original übernommen. */
    const drawDots = (
      gc: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      t: number,
      levelIn: number,
      tn: IrisTone,
      dark: boolean,
    ) => {
      const sz = propsRef.current.size;
      const count = propsRef.current.mini ? Math.trunc(Math.min(380, Math.max(96, sz * sz * 0.034))) : Math.trunc(Math.min(560, Math.max(104, sz * sz * 0.055 + 84)));
      // Nello = Logo: die weich verformte Iris, schwarz und grau, nie orange (Stefan, 16.12.2026).
      // Zahl und Stärke der Punkte wie in scripts/gen-aven.py und AvenIris am iPhone.
      const logo = tn !== "weiss";
      const [amount, thick, cut] = sz < 24 ? [110, 3.3, 0.46] : sz < 34 ? [170, 2.7, 0.44] : sz < 60 ? [230, 2.15, 0.4] : sz < 120 ? [340, 1.7, 0] : [460, 1.4, 0];
      // Wörter brauchen mehr Punkte als die Kugel.
      const pts = lattice(logo ? (sim.shown && !propsRef.current.calm && (sim.word || t - sim.spellEnd < 1) ? Math.max(amount, count) : amount) : count);
      // Präsentation (Stefan, 11.12.2026, 16:08 Uhr): Netz etwas
      // kompakter als im Original (Faktor 0.9), Punkte dafür dicker
      // (s. Sichtbarkeits-Anhebung unten) — Kugel wirkt dichter.
      const radius = sz * 0.46 * sim.p.scale * 0.9;
      const dtI = lastNow ? Math.min(0.05, t - lastNow) : 0.016;
      lastNow = t;
      if (!drag) {
        spinYaw += spinV * dtI;
        spinV *= Math.exp(-dtI * 1.6);
        spinPitch *= Math.exp(-dtI * 0.8);
      }
      const ccx = cw / 2, ccy = ch / 2;
      hov += ((hover && !drag ? 1 : 0) - hov) * (1 - Math.exp(-dtI * 8));
      tiltX += ((hover ? Math.max(-0.5, Math.min(0.5, (mx - ccx) / sz)) : 0) - tiltX) * (1 - Math.exp(-dtI * 6));
      tiltY += ((hover ? Math.max(-0.5, Math.min(0.5, (my - ccy) / sz)) : 0) - tiltY) * (1 - Math.exp(-dtI * 6));
      const yaw = sim.phase * 1.5 + spinYaw + tiltX * 0.9;
      const pitch = 0.32 + 0.62 * sim.flat + spinPitch + tiltY * 0.7;
      const cyaw = Math.cos(yaw);
      const syaw = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp2 = Math.sin(pitch);
      const breath = (0.025 + sim.p.pulse) * Math.sin(t * 1.0) + levelIn * 0.07;
      const swell = 0.7 + sim.p.spread * 2.2;
      const focal = radius * 5.6;
      const near = radius * 0.75;
      const unit = Math.max(0.62, radius / 44);
      const goals: Goal[] = sim.shown ? targets(sim.shown, pts.length, sz) : [];
      const forming = sim.word !== null;
      // Verformung: beim Schreiben eines Worts ruht sie, sonst Formenfolge;
      // „complete“ zerstäubt einmal kurz und setzt sich wieder zusammen.
      const stNow = propsRef.current.state;
      const thinkingNow = stNow === "thinking" || stNow === "analyzing" || stNow === "reasoning" || stNow === "generating";
      const bt = t - sim.burstAt;
      const burst = bt >= 0 && bt < 1.9 ? Math.sin((bt / 1.9) * Math.PI) : 0;
      // Immer die verformte Kugel (Stefan, 15.12.2026): keine Buchstaben und Formen
      // mehr beim Denken; nur ein Wort oder „complete" verändert sie noch.
      let morph = { shape: "dust" as Shape, w: 0 };
      if (burst > morph.w) morph = { shape: "dust", w: burst };
      gc.setTransform(dpr, 0, 0, dpr, 0, 0);
      gc.clearRect(0, 0, cw, ch);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        // Ruhigere Wellen (Stefan, 23:45 Uhr): alle Zeit-Faktoren
        // der Umgebungs-Bewegung deutlich verlangsamt.
        const wave =
          0.1 *
          Math.sin(p[0] * 2.3 + t * 0.55) *
          Math.sin(p[1] * 2.9 - t * 0.45 + 1.3) *
          Math.sin(p[2] * 2.1 + t * 0.65 + 0.5);
        const ripple = 0.018 * Math.sin(p[0] * 5.1 - t * 0.8 + p[1] * 3.7);
        const voice = levelIn * 0.16 * Math.sin(p[1] * 6.0 - t * 4.2);
        // Verformung der Kopf-Iris: zwei langsame, nie deckungsgleiche
        // Wellen ziehen die Wolke zu einer weichen, wandernden Form.
        const lobe = !forming
          ? (propsRef.current.mini ? 1 : 0.95 + 0.35 * sim.twist) * (0.2 * Math.sin(p[0] * 1.7 + t * 0.34) * Math.cos(p[1] * 1.4 - t * 0.27) +
            0.13 * Math.sin(p[2] * 2.3 + p[1] * 0.8 + t * 0.41 + 1.1))
          : 0;
        const fl = propsRef.current.flow;
        const ft = 13.2 + t * 2.6;
        const melt = fl
          ? 1.6 * (0.22 * Math.sin(p[0] * 1.7 + ft * 0.42) * Math.cos(p[1] * 1.4 - ft * 0.33) + 0.15 * Math.sin(p[2] * 2.3 + p[1] * 0.8 + ft * 0.5 + 1.1) + 0.09 * Math.sin(p[0] * 2.3 + ft * 0.55) * Math.sin(p[1] * 2.9 - ft * 0.45))
          : 0;
        // Zeiger-Verformung (Stefan, 16.12.2026): ruhig, aber die Kugel dehnt sich zur Zeigerseite
        // (links/rechts/oben/unten) und wird auf der Gegenseite kleiner; dazu ein langsames Atmen.
        const hvx = Math.max(-1, Math.min(1, tiltX * 2)), hvy = Math.max(-1, Math.min(1, tiltY * 2));
        const hv = 1 + hov * (0.42 * (hvx * p[0] + hvy * p[1]) + 0.07 * Math.sin(t * 1.1 + p[2] * 1.6) + 0.08);
        // Ruhige Puls-Welle nur im Zustand „calm" (KI-Seiten-Kopf, 20.12.2026): eine langsame
        // Welle läuft über die Wolke, jeder Punkt pulsiert phasenversetzt in Größe und Sichtbarkeit.
        const calmS = stNow === "calm" ? Math.sin(t * 0.8 + p[0] * 2.2 + p[1] * 2.7 + p[2] * 1.6) : 0;
        const r = (fl ? radius * hv * (1 + melt) : radius * hv * (1 + ((wave + ripple) * swell * (propsRef.current.mini ? 1.6 : 1) + lobe) + breath + voice) * (1 + 0.14 * sim.flat)) * (1 + 0.05 * calmS);
        // Formziel je Punkt, versetzt gestartet (fließt statt umzuschalten).
        let q0 = p[0], q1 = p[1], q2 = p[2], dust = 0;
        if (morph.w > 0.001) {
          const lag = frac(Math.sin(i * 91.17 + 0.3) * 51231.13);
          const wi = smooth01(morph.w * 1.45 - lag * 0.45);
          if (wi > 0) {
            const g = shapeVec(morph.shape, p, i, t);
            q0 += (g[0] - q0) * wi;
            q1 += (g[1] - q1) * wi;
            q2 += (g[2] - q2) * wi;
            if (morph.shape === "dust") dust = wi;
          }
        }
        // Knall: jeder Punkt fliegt mit eigener Wucht radial nach außen (bis ~3,6 × Radius) und kehrt dann
        // mit Verzögerung zurück; die Kugel ordnet sich neu.
        let boom = 0;
        const bu = t - sim.blastAt;
        if (bu >= 0 && bu < 1.0) {
          const hb = frac(Math.sin(i * 53.31 + 2.1) * 9137.7);
          // Kurz raus (0,22 s), sofort zurück (fertig nach ~0,9 s), nicht so weit: die Kugel setzt sich gleich wieder zusammen (Stefan, 17.12. 19:25).
          const up = Math.min(1, bu / 0.22);
          const eo = 1 - (1 - up) * (1 - up) * (1 - up);
          const back = bu < 0.26 ? 0 : smooth01((bu - 0.26) / (0.62 - hb * 0.18));
          boom = eo * (1 - back);
          const k = 1 + (0.7 + 1.3 * hb) * boom;
          q0 *= k; q1 *= k; q2 *= k;
        }
        const tw = sim.twist * q1 * 1.1 * Math.sin(t * 0.7);
        const px0 = q0 * Math.cos(tw) - q2 * Math.sin(tw);
        const pz0 = q0 * Math.sin(tw) + q2 * Math.cos(tw);
        const x = (px0 * cyaw - pz0 * syaw) * r;
        const zr = (px0 * syaw + pz0 * cyaw) * r;
        const yr = q1 * r * (1 - 0.8 * sim.flat);
        const y = yr * cp - zr * sp2;
        const z = yr * sp2 + zr * cp;
        const scale = focal / (focal - z);
        const front = Math.min(1, Math.max(0, (z / radius + 1) / 2));
        const blur = Math.min(1, Math.max(0, Math.abs(z - near) / (radius * 1.5)));
        // Feinere Punkte (Stefan, 19:21 Uhr — die Iris-Punkte waren
        // viel zu dick): Basis-Durchmesser ~40 % kleiner, auch der
        // Tiefenunschärfe-Anteil schmaler.
        const d = unit * (0.55 + 0.38 * front) * scale + blur * blur * unit * 0.5;
        const alpha =
          ((0.34 + 0.66 * front * front) * (1 - blur * 0.3)) / (1 + blur * blur * 0.9) *
          sim.p.bright;
        let px = cx + x * scale;
        let py = cy + y * scale;
        if (hov > 0.01 && !forming) {
          const ddx = px - mx, ddy = py - my, dist = Math.hypot(ddx, ddy) + 0.001, reach = radius * 0.7;
          if (dist < reach) {
            const push = (1 - dist / reach) ** 2 * radius * 0.2 * hov * (0.3 + 0.7 * front);
            px += (ddx / dist) * push;
            py += (ddy / dist) * push;
          }
        }
        // Staub: feinere, leicht flimmernde Punkte.
        let dia = d * (1 - 0.32 * dust) * (1 + 0.5 * boom);
        let al = alpha * (1 - 0.22 * dust * (0.6 + 0.4 * Math.sin(t * 3 + i))) * (1 - 0.45 * boom);
        let spelled = 0;
        if (i < goals.length) {
          const goal = goals[i];
          const rnd = ((i * 2654435761) % 1000) / 1000;
          let u: number;
          if (forming) {
            const k = Math.min(
              1,
              Math.max(0, (t - sim.spellStart - 0.1 - goal.z * 0.55 - rnd * 0.14) / 0.62),
            );
            const e = k - 1;
            u = 1 + 2.2 * e * e * e + 1.2 * e * e;
          } else {
            const k = Math.min(1, Math.max(0, (t - sim.spellEnd - rnd * 0.32) / 0.6));
            u = 1 - k * k * (3 - 2 * k);
          }
          if (u > 0.001) {
            const tx = cx + goal.x;
            const ty = cy + goal.y;
            const ox = px - cx;
            const oy = py - cy;
            const ol = Math.sqrt(ox * ox + oy * oy) + 0.001;
            const swirl = radius * (0.6 + 0.5 * rnd);
            const p1x = px - (oy / ol) * swirl;
            const p1y = py + (ox / ol) * swirl - radius * 0.2;
            const p2x = tx + (rnd - 0.5) * radius * 0.7;
            const p2y = ty - radius * (0.4 + 0.6 * rnd);
            const v = Math.min(1, u);
            spelled = v;
            const wgt = 1 - v;
            px =
              wgt * wgt * wgt * px +
              3 * wgt * wgt * v * p1x +
              3 * wgt * v * v * p2x +
              v * v * v * tx;
            py =
              wgt * wgt * wgt * py +
              3 * wgt * wgt * v * p1y +
              3 * wgt * v * v * p2y +
              v * v * v * ty;
            if (u > 1) {
              px += (tx - p2x) * (u - 1) * 1.2;
              py += (ty - p2y) * (u - 1) * 1.2;
            }
            dia = d + (unit * 1.55 - d) * v + Math.sin(v * Math.PI) * unit * 0.4;
            al = al + (1 - al) * v;
          }
        }
        if (logo) {
          if (front < cut && spelled < 0.02) continue;
          const dot = (radius / 46) * (0.8 + 0.75 * front) * scale * thick;
          const see = Math.min(1, 0.2 + 0.76 * front * front + (cut ? 0.2 : 0));
          const out = (dot + (dia * 1.3 + 0.3 - dot) * spelled) * (1 + 0.04 * calmS);
          const k = front + (1 - front) * spelled;
          // Auf der Website bleibt die Iris, wie sie dort gestaltet ist (grau); in der App trägt Nello die Markentöne.
          const [near, far] = onSite ? (dark ? [[243, 242, 241], [102, 101, 100]] : [[28, 27, 26], [177, 176, 175]]) : GRAU[dark ? "dunkel" : "hell"];
          const [g, gg, gb] = [0, 1, 2].map((n) => Math.round(far[n] + (near[n] - far[n]) * k));
          const aLogo = Math.min(1, (see + (1 - see) * spelled) * (1 + 0.09 * calmS));
          const bunt = spelled > 0.02 && !!sim.shown && sim.shown.startsWith("icon:") && !propsRef.current.calm;
          gc.fillStyle = `rgba(${g},${gg},${gb},${(bunt ? aLogo * (1 - spelled) : aLogo).toFixed(3)})`;
          gc.beginPath();
          gc.arc(px, py, out / 2, 0, Math.PI * 2);
          gc.fill();
          if (bunt) {
            // Formen aus Putzzeug: jeder Punkt in einer eigenen frischen Farbe.
            const cs = Math.abs(Math.sin(p[0] * 12.9898 + p[1] * 78.233 + p[2] * 37.719) * 43758.5453) * 997;
            const c = FORM_FARBEN[Math.abs(Math.trunc(cs)) % FORM_FARBEN.length];
            gc.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${Math.min(1, aLogo * spelled).toFixed(3)})`;
            gc.beginPath();
            gc.arc(px, py, out / 2, 0, Math.PI * 2);
            gc.fill();
          }
          continue;
        }
        // Sichtbarkeits-Anhebung (s. Kopf): erst NACH der Original-Rechnung.
        // Zweite Stufe (Stefan, 11.12.2026, 15:58 Uhr): Die Kugel war an
        // der Begrüßung praktisch unsichtbar — Punkte jetzt deutlich
        // größer und Alpha mit hohem Sockel, damit auch die Rückseite
        // auf hellem Grund satt Blau/Violett trägt.
        // GRAU-Ausnahme (23:45 Uhr): dezentes Grau bleibt dezent —
        // nur eine leichte Anhebung statt der satten Farb-Stufe.
        al = Math.min(1, al * 1.55 + 0.16);
        dia = dia * 1.5 + 0.4;
        if (calmS) { al = Math.min(1, al * (1 + 0.09 * calmS)); dia *= 1 + 0.04 * calmS; }
        // Stabiler Farb-Seed je Punkt aus seiner Gitter-Position:
        // beim Ton „farben" behält jeder Lade-Punkt seine eigene Farbe.
        const seed = Math.abs(Math.sin(p[0] * 12.9898 + p[1] * 78.233 + p[2] * 37.719) * 43758.5453) * 997;
        gc.fillStyle = dotColor(tn, front, al, dark, seed);
        gc.beginPath();
        gc.arc(px, py, dia / 2, 0, Math.PI * 2);
        gc.fill();
      }
    };

    if (reduced) {
      // Original: TimelineView pausiert, now = 0 — ein Standbild.
      draw(0);
      // Standbild folgt dem Modus (Stefan, 21.12.2026: im Dunkeln stand noch das dunkle Bild von vorher).
      const mo = new MutationObserver(() => draw(0));
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      return () => mo.disconnect();
    }

    const loop = () => {
      // Mit Knall (Nello-Gruß) immer zeichnen, solange die Seite sichtbar ist: sonst konnte das Bild im zerstreuten Zustand stehen bleiben.
      if ((visible || propsRef.current.blast !== undefined) && pageVisible) draw(performance.now() / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 },
    );
    io.observe(wrap);
    const onVis = () => {
      pageVisible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      wrap.removeEventListener("pointermove", onMove);
      wrap.removeEventListener("pointerdown", onDown);
      wrap.removeEventListener("pointerup", onUp);
      wrap.removeEventListener("pointercancel", onUp);
      wrap.removeEventListener("pointerleave", onLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, still]);

  return (
    <span
      ref={wrapRef}
      className={`relative inline-block shrink-0 ${className}`}
      style={{ width: size, height: size, touchAction: size >= 60 ? "none" : undefined, cursor: size >= 60 ? "grab" : undefined }}
      aria-hidden
    >
      <canvas
        ref={canvasRef}
        className="iris-cv"
        style={{
          width: size * 3.4,
          height: blast !== undefined ? size * 3.4 : size * 1.5,
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          pointerEvents: "none",
        }}
      />
    </span>
  );
}
