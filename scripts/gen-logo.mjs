#!/usr/bin/env node
/**
 * Erzeugt die statischen Logo-SVGs (Favicon + PWA-Icons) aus demselben
 * Algorithmus wie src/lib/logodots.ts — HANDGEZEICHNETE Ringlinie
 * (feine Stift-Wackler, wechselnde Strichstärke 2,6–3,6, offener
 * Strich mit Enden-Versatz) + Punktefeld, hier eingefroren (ohne
 * Animation). Spiegelt die TS-Fassung 1:1 (gleiche PRNG-Sequenz) und
 * PRÜFT per Assertion: Enthalten-Beweis der Punkte, Breitenbereich
 * der Linie und dass der Enden-Versatz sichtbar vorhanden ist.
 * Aufruf: node scripts/gen-logo.mjs
 * Schreibt: public/favicon.svg, public/icons/icon-any.svg,
 *           public/icons/icon-maskable.svg
 */
import { writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RING_R = 47;
const DOT_LIMIT = 42.0;
const HARMONICS = [
  { k: 2, amp: 1.05, phase: 2.8 },
  { k: 3, amp: 0.65, phase: 5.0 },
  { k: 5, amp: 0.5, phase: 0.9 },
  { k: 7, amp: 0.25, phase: 3.7 },
];
const FINE_HARMONICS = [
  { k: 13, amp: 0.22, phase: 1.3 },
  { k: 21, amp: 0.14, phase: 4.1 },
  { k: 29, amp: 0.09, phase: 2.2 },
  { k: 43, amp: 0.05, phase: 5.6 },
];
const sumH = (t, hs) => hs.reduce((s, h) => s + h.amp * Math.sin(h.k * t + h.phase), 0);
const ringRadiusAt = (t, base = RING_R) =>
  base + (sumH(t, HARMONICS) + sumH(t, FINE_HARMONICS)) * (base / RING_R);
const strokeWidthAt = (t) =>
  Math.min(3.6, Math.max(2.6, 3.15 + 0.5 * Math.sin(t + 0.7) + 0.3 * Math.sin(2 * t + 2.9) + 0.15 * Math.sin(3 * t + 5.1)));

const STROKE_START = -1.15;
const STROKE_OVERLAP = 0.42;
const STROKE_DRIFT = 1.3;
const DRIFT_RAMP = 0.18;
const smoothstep = (u) => {
  const t = Math.min(1, Math.max(0, u));
  return t * t * (3 - 2 * t);
};
const strokeDriftAt = (t) =>
  STROKE_DRIFT * smoothstep((t - (STROKE_START + Math.PI * 2 - DRIFT_RAMP)) / (STROKE_OVERLAP + DRIFT_RAMP));
const strokeRadiusAt = (t, base = RING_R) => ringRadiusAt(t, base) + strokeDriftAt(t) * (base / RING_R);

const f2 = (n) => Math.round(n * 100) / 100;

function openPath(pts) {
  let d = `M ${f2(pts[0][0])} ${f2(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += ` C ${f2(p1[0] + (p2[0] - p0[0]) / 6)} ${f2(p1[1] + (p2[1] - p0[1]) / 6)}, ${f2(p2[0] - (p3[0] - p1[0]) / 6)} ${f2(p2[1] - (p3[1] - p1[1]) / 6)}, ${f2(p2[0])} ${f2(p2[1])}`;
  }
  return d;
}

function handRingSegments(base = RING_R) {
  const span = Math.PI * 2 + STROKE_OVERLAP;
  const step = 0.03;
  const count = Math.ceil(span / step);
  const pts = [];
  for (let i = 0; i <= count; i++) {
    const theta = STROKE_START + (i / count) * span;
    const r = strokeRadiusAt(theta, base);
    pts.push([50 + r * Math.cos(theta), 50 + r * Math.sin(theta)]);
  }
  const SEGMENTS = 16;
  const per = (pts.length - 1) / SEGMENTS;
  const segments = [];
  for (let s = 0; s < SEGMENTS; s++) {
    const from = Math.max(0, Math.round(s * per) - 2);
    const to = Math.min(pts.length - 1, Math.round((s + 1) * per) + 2);
    const midTheta = STROKE_START + ((from + to) / 2 / count) * span;
    segments.push({
      d: openPath(pts.slice(from, to + 1)),
      width: Math.round(strokeWidthAt(midTheta) * 100) / 100,
    });
  }
  return segments;
}

const round1 = (n) => Math.round(n * 10) / 10;

function logoDots(seed = 20261209) {
  const rand = mulberry32(seed);
  const dots = [];
  const step = 9.4;
  for (let gy = step / 2; gy < 100; gy += step) {
    for (let gx = step / 2; gx < 100; gx += step) {
      const cx = gx + (rand() - 0.5) * 4.4;
      const cy = gy + (rand() - 0.5) * 4.4;
      const dist = Math.hypot(cx - 50, cy - 50);
      const r = 2.4 + rand() * 1.8;
      const room = DOT_LIMIT - dist - r;
      if (room < 0.6) continue;
      const amp = Math.min(1.8 + rand() * 3.4, room);
      const angle = rand() * Math.PI * 2;
      const dx = Math.cos(angle) * amp;
      const dy = Math.sin(angle) * amp;
      const perp = amp * (0.3 + rand() * 0.5) * (rand() < 0.5 ? -1 : 1);
      const mx = dx / 2 - dy * (perp / Math.max(amp, 0.001));
      const my = dy / 2 + dx * (perp / Math.max(amp, 0.001));
      dots.push({
        cx: round1(cx), cy: round1(cy), r: round1(r),
        dx: round1(dx), dy: round1(dy), mx: round1(mx), my: round1(my),
        dur: round1(2.2 + rand() * 3.6), delay: round1(-rand() * 6),
      });
    }
  }
  return dots;
}

/* ── Nachweise numerisch prüfen ──────────────────────────────────── */
let ringMin = Infinity;
let inkMin = Infinity;
let clipMin = Infinity;
let wMin = Infinity;
let wMax = 0;
for (let i = 0; i < 14400; i++) {
  const t = (i / 14400) * Math.PI * 2;
  const r = ringRadiusAt(t);
  const w = strokeWidthAt(t);
  ringMin = Math.min(ringMin, r);
  inkMin = Math.min(inkMin, r - w / 2);
  clipMin = Math.min(clipMin, r - w / 2 - 0.8);
  wMin = Math.min(wMin, w);
  wMax = Math.max(wMax, w);
}
const inkBreathing = inkMin * 0.988; // schlimmster Atem-Schrumpf
console.log(
  `Handlinie: Formradius min ${ringMin.toFixed(2)}, Strichstärke ${wMin.toFixed(2)}–${wMax.toFixed(2)}, innere Tintenkante ${inkMin.toFixed(2)} (mit Atmung ${inkBreathing.toFixed(2)}), Clip-Min ${clipMin.toFixed(2)}`,
);
if (!(wMin >= 2.6 && wMax <= 3.6)) throw new Error(`Strichstärke außerhalb 2,6–3,6: ${wMin}–${wMax}`);

// Enden-Versatz: Strichende muss ~STROKE_DRIFT außerhalb der Form liegen.
const endTheta = STROKE_START + Math.PI * 2 + STROKE_OVERLAP;
const endDrift = strokeRadiusAt(endTheta) - ringRadiusAt(endTheta);
console.log(`Enden-Versatz am Strichende: +${endDrift.toFixed(2)} Einheiten nach außen (Ziel ~${STROKE_DRIFT})`);
if (!(endDrift > STROKE_DRIFT - 0.05)) throw new Error(`Enden-Versatz fehlt: ${endDrift}`);

const dots = logoDots();
let maxExtent = 0;
let maxDrift = 0;
for (const d of dots) {
  const dist = Math.hypot(d.cx - 50, d.cy - 50);
  const drift = Math.max(Math.hypot(d.dx, d.dy), Math.hypot(d.mx, d.my));
  maxDrift = Math.max(maxDrift, drift);
  maxExtent = Math.max(maxExtent, dist + d.r + drift);
  if (!(d.r >= 2.4 && d.r <= 4.2)) throw new Error(`Punktradius außerhalb 2.4–4.2: ${d.r}`);
}
console.log(
  `Punkte: ${dots.length}, Radien 2.4–4.2, max. Auslenkung ${maxDrift.toFixed(2)}, max. Ausdehnung (Abstand+Radius+Drift) ${maxExtent.toFixed(2)} ≤ Grenze ${DOT_LIMIT} (+0,2 Rundung)`,
);
if (!(maxExtent <= DOT_LIMIT + 0.2)) throw new Error(`Enthalten-Beweis verletzt: ${maxExtent} > ${DOT_LIMIT}`);
if (!(maxExtent < clipMin)) throw new Error(`Punkt könnte die Clip-Kante erreichen: ${maxExtent} ≥ ${clipMin}`);
if (!(maxExtent < inkBreathing)) throw new Error(`Punkt könnte die Tintenkante erreichen: ${maxExtent} ≥ ${inkBreathing}`);
console.log("Enthalten-Beweis OK — kein Punkt erreicht die Linie.");

/* ── SVGs schreiben ────────────────────────────────────────────────── */
const segments = handRingSegments(47);
const ringSvg = segments
  .map((s) => `<path d="${s.d}" fill="none" stroke="#111111" stroke-width="${s.width}" stroke-linecap="round"/>`)
  .join("");
const dotsSvg = dots.map((d) => `<circle cx="${d.cx}" cy="${d.cy}" r="${d.r}"/>`).join("");
const mark = (transform) =>
  `<g transform="${transform}">${ringSvg}<g fill="#111111">${dotsSvg}</g></g>`;

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#ffffff"/>
  ${mark("translate(26 26) scale(4.6)")}
</svg>
`;
const iconAny = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#ffffff"/>
  ${mark("translate(26 26) scale(4.6)")}
</svg>
`;
const iconMaskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#ffffff"/>
  ${mark("translate(66 66) scale(3.8)")}
</svg>
`;

writeFileSync(join(root, "public/favicon.svg"), favicon);
writeFileSync(join(root, "public/icons/icon-any.svg"), iconAny);
writeFileSync(join(root, "public/icons/icon-maskable.svg"), iconMaskable);
console.log(`Logo-Icons erzeugt (${segments.length} Strich-Segmente, ${dots.length} Punkte je Icon, Handlinie mit Enden-Versatz).`);
