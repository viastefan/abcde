/**
 * Punkte-Feld + HANDGEZEICHNETE Ringlinie des Schifta-Logos — EINE
 * Quelle für App-Komponente und statische Icons (scripts/gen-logo.mjs
 * spiegelt denselben Algorithmus und prüft die Zahlen per Assertion).
 *
 * Motiv (Nutzer-Vorgabe 9. Dez. 2026, Paket „Handschrift"): ein Kreis,
 * gefüllt mit vielen Punkten — die Umrisslinie sieht aus wie mit dem
 * Stift gezogen:
 *   · langsame organische Form (Harmonische k=2..7, ±~4 %) PLUS feine
 *     hochfrequente Wackler (k=13..43) — der Strich zittert leicht,
 *     wie eine echte Handlinie;
 *   · die Strichstärke variiert weich entlang des Pfades (2,6–3,6);
 *   · der Strich ist OFFEN: Er läuft gut 24° über den Schließpunkt
 *     hinaus und seine Enden treffen sich NICHT sauber — das Ende
 *     driftet auf den letzten ~35° sanft um bis zu 1,3 Einheiten nach
 *     außen und zieht am Anfang vorbei (Stift landet minimal daneben).
 * Die Linie „atmet" in der App weiter langsam (.logo-ring in
 * globals.css, nicht-uniforme Skalierung) — der Enden-Versatz steckt
 * in der Pfadgeometrie selbst und bleibt in jeder Atem-Phase bestehen.
 * Die Punkte wirken wie im Kreis „eingefangen": Sie schweben auf
 * gekrümmten Bahnen, verlassen die Form aber NIE.
 *
 * Enthalten-Beweis (mit den Formeln unten, 14 400 Winkel-Stichproben):
 *   Formradius R(θ) ∈ [45.25, 49.02] (Basis 47, ohne Enden-Drift —
 *   die Drift zeigt nur nach außen und verkleinert die Innenkante nie).
 *   Strichstärke w(θ) ∈ [2,60, 3,50] (hart geklemmt auf [2,6, 3,6]).
 *   Innere Tintenkante: min über θ von (R(θ) − w(θ)/2) = 43.95.
 *   Die Atmung skaliert schlimmstenfalls mit Faktor 0,988
 *   → effektive Tintenkante 43.42.
 *   Jeder Punkt erfüllt per Konstruktion
 *       Abstand(Mitte) + Punktradius + max. Auslenkung ≤ 42.0
 *   (DOT_LIMIT) — also ≥ 1,42 Einheiten Luft zur Tintenkante, selbst
 *   im ungünstigsten Atem-Moment. Zusätzlich clippt das SVG hart an
 *   der Innenform (R(θ) − w(θ)/2 − 0,8; kleinster Radius 43.15) —
 *   auch diese Kante erreicht kein Punkt (42.0 < 43.15).
 *
 * Deterministischer Zufall (fester Seed) → Server- und Client-Render
 * sind identisch, kein Hydration-Versatz.
 */

export type LogoDot = {
  cx: number;
  cy: number;
  r: number;
  /** Endpunkt der Schwebebahn (SVG-Einheiten) */
  dx: number;
  dy: number;
  /** Zwischenpunkt der Bahn — macht die Bewegung gekrümmt/organisch */
  mx: number;
  my: number;
  /** Sekunden, negativer Delay-Wert inklusive */
  dur: number;
  delay: number;
};

/** Mulberry32 — kleiner, deterministischer PRNG. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** ViewBox ist 100×100, Formmitte 50/50, Basis-Ringradius 47. */
export const LOGO_RING_R = 47;

/**
 * Langsame organische Abweichung des Ringradius: vier weiche
 * Harmonische — die Grundform ist leicht blobartig, nicht rund.
 */
const HARMONICS: { k: number; amp: number; phase: number }[] = [
  { k: 2, amp: 1.05, phase: 2.8 },
  { k: 3, amp: 0.65, phase: 5.0 },
  { k: 5, amp: 0.5, phase: 0.9 },
  { k: 7, amp: 0.25, phase: 3.7 },
];

/**
 * Feine, hochfrequente Wackler — das „Zittern" einer echten
 * Stiftlinie auf dem Papier (Gesamt-Amplitude max. ±0,50).
 */
const FINE_HARMONICS: { k: number; amp: number; phase: number }[] = [
  { k: 13, amp: 0.22, phase: 1.3 },
  { k: 21, amp: 0.14, phase: 4.1 },
  { k: 29, amp: 0.09, phase: 2.2 },
  { k: 43, amp: 0.05, phase: 5.6 },
];

const sumHarmonics = (
  theta: number,
  hs: { k: number; amp: number; phase: number }[],
): number => hs.reduce((s, h) => s + h.amp * Math.sin(h.k * theta + h.phase), 0);

/** Nur die langsame organische Abweichung (ohne Stift-Wackler). */
export function ringDeviation(theta: number): number {
  return sumHarmonics(theta, HARMONICS);
}

/**
 * Formradius an einem Winkel (langsame Form + feine Wackler, OHNE
 * Enden-Drift); Abweichungen skalieren mit dem Basisradius.
 */
export function ringRadiusAt(theta: number, base: number = LOGO_RING_R): number {
  const dev = sumHarmonics(theta, HARMONICS) + sumHarmonics(theta, FINE_HARMONICS);
  return base + dev * (base / LOGO_RING_R);
}

/** Kleinster Formradius (Basis 47) — gemessen 45.25. */
export const LOGO_RING_MIN_R = (() => {
  let min = Infinity;
  for (let i = 0; i < 720; i++) min = Math.min(min, ringRadiusAt((i / 720) * Math.PI * 2));
  return Math.round(min * 100) / 100;
})();

/**
 * Strichstärke der Handlinie an einem Winkel: weicher Verlauf
 * zwischen 2,6 und 3,6 (gemessen 2,60–3,50), wie ein Stift, dessen
 * Druck beim Ziehen leicht wechselt.
 */
export function strokeWidthAt(theta: number): number {
  const w =
    3.15 +
    0.5 * Math.sin(theta + 0.7) +
    0.3 * Math.sin(2 * theta + 2.9) +
    0.15 * Math.sin(3 * theta + 5.1);
  return Math.min(3.6, Math.max(2.6, w));
}

/* ── Der offene Hand-Strich ──────────────────────────────────────── */

/** Startwinkel des Strichs (oben rechts, ~ −66°). */
export const LOGO_STROKE_START = -1.15;
/** So weit zieht der Stift über den Schließpunkt hinaus (~24°). */
export const LOGO_STROKE_OVERLAP = 0.42;
/** Radialer Versatz des Strich-Endes nach außen (Einheiten). */
export const LOGO_STROKE_DRIFT = 1.3;
/** Ab hier (vor dem Schließpunkt) beginnt das sanfte Abdriften. */
const DRIFT_RAMP = 0.18;

const smoothstep = (u: number): number => {
  const t = Math.min(1, Math.max(0, u));
  return t * t * (3 - 2 * t);
};

/**
 * Radialer Versatz des Strichs an einem (absoluten) Winkel: 0 auf der
 * ganzen Runde, dann sanfter Anstieg bis LOGO_STROKE_DRIFT am Ende —
 * das Ende landet leicht außerhalb und zieht am Anfang vorbei.
 */
export function strokeDriftAt(theta: number): number {
  const close = LOGO_STROKE_START + Math.PI * 2;
  const u = (theta - (close - DRIFT_RAMP)) / (LOGO_STROKE_OVERLAP + DRIFT_RAMP);
  return LOGO_STROKE_DRIFT * smoothstep(u);
}

/** Radius des tatsächlich gezogenen Strichs (Form + Enden-Drift). */
function strokeRadiusAt(theta: number, base: number): number {
  return ringRadiusAt(theta, base) + strokeDriftAt(theta) * (base / LOGO_RING_R);
}

const f2 = (n: number) => Math.round(n * 100) / 100;

/** Offener Catmull-Rom→Bézier-Pfad durch die gegebenen Punkte. */
function openPath(pts: [number, number][]): string {
  let d = `M ${f2(pts[0][0])} ${f2(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${f2(c1x)} ${f2(c1y)}, ${f2(c2x)} ${f2(c2y)}, ${f2(p2[0])} ${f2(p2[1])}`;
  }
  return d;
}

export type LogoStrokeSegment = { d: string; width: number };

/**
 * Die Handlinie als 16 überlappende Segmente — jedes mit eigener
 * Strichstärke aus dem weichen Breitenprofil (SVG kann keine
 * variable Breite in einem Pfad; runde Strich-Enden + Überlappung
 * lassen die Nähte verschwinden).
 */
export function handRingSegments(base: number = LOGO_RING_R): LogoStrokeSegment[] {
  const span = Math.PI * 2 + LOGO_STROKE_OVERLAP;
  const step = 0.03;
  const count = Math.ceil(span / step);
  const pts: [number, number][] = [];
  for (let i = 0; i <= count; i++) {
    const theta = LOGO_STROKE_START + (i / count) * span;
    const r = strokeRadiusAt(theta, base);
    pts.push([50 + r * Math.cos(theta), 50 + r * Math.sin(theta)]);
  }
  const SEGMENTS = 16;
  const per = (pts.length - 1) / SEGMENTS;
  const segments: LogoStrokeSegment[] = [];
  for (let s = 0; s < SEGMENTS; s++) {
    const from = Math.max(0, Math.round(s * per) - 2);
    const to = Math.min(pts.length - 1, Math.round((s + 1) * per) + 2);
    const midTheta = LOGO_STROKE_START + (((from + to) / 2) / count) * span;
    segments.push({
      d: openPath(pts.slice(from, to + 1)),
      width: Math.round(strokeWidthAt(midTheta) * 100) / 100,
    });
  }
  return segments;
}

/**
 * Geschlossene Clip-Innenform: Formradius minus halbe Strichstärke
 * minus 0,8 Sicherheitsabstand — liegt überall sicher INNERHALB der
 * Tintenkante (kleinster Radius 43.15, siehe Beweis oben).
 */
export function ringClipPath(steps = 72): string {
  const pts: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const r = ringRadiusAt(theta) - strokeWidthAt(theta) / 2 - 0.8;
    pts.push([50 + r * Math.cos(theta), 50 + r * Math.sin(theta)]);
  }
  let d = `M ${f2(pts[0][0])} ${f2(pts[0][1])}`;
  for (let i = 0; i < steps; i++) {
    const p0 = pts[(i - 1 + steps) % steps];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % steps];
    const p3 = pts[(i + 2) % steps];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${f2(c1x)} ${f2(c1y)}, ${f2(c2x)} ${f2(c2y)}, ${f2(p2[0])} ${f2(p2[1])}`;
  }
  return `${d} Z`;
}

/**
 * Bewiesene Obergrenze für Abstand + Punktradius + Auslenkung jedes
 * Punkts (Herleitung im Kopfkommentar): 42.0.
 */
export const LOGO_DOT_LIMIT = 42.0;

const round1 = (n: number) => Math.round(n * 10) / 10;

export function logoDots(seed = 20261209): LogoDot[] {
  const rand = mulberry32(seed);
  const dots: LogoDot[] = [];
  const step = 9.4;
  for (let gy = step / 2; gy < 100; gy += step) {
    for (let gx = step / 2; gx < 100; gx += step) {
      const cx = gx + (rand() - 0.5) * 4.4;
      const cy = gy + (rand() - 0.5) * 4.4;
      const dist = Math.hypot(cx - 50, cy - 50);
      const r = 2.4 + rand() * 1.8; // größere Punkte: 2.4–4.2
      // Auslenkung so kappen, dass der Punkt die Form nie verlässt:
      // Abstand + Radius + Auslenkung ≤ DOT_LIMIT (Beweis oben).
      const room = LOGO_DOT_LIMIT - dist - r;
      if (room < 0.6) continue;
      const amp = Math.min(1.8 + rand() * 3.4, room); // weiter schweben: bis 5.2
      const angle = rand() * Math.PI * 2;
      const dx = Math.cos(angle) * amp;
      const dy = Math.sin(angle) * amp;
      // Zwischenpunkt quer zur Bahn → gekrümmte, organische Schwebebahn.
      const perp = amp * (0.3 + rand() * 0.5) * (rand() < 0.5 ? -1 : 1);
      const mx = dx / 2 - dy * (perp / Math.max(amp, 0.001));
      const my = dy / 2 + dx * (perp / Math.max(amp, 0.001));
      dots.push({
        cx: round1(cx),
        cy: round1(cy),
        r: round1(r),
        dx: round1(dx),
        dy: round1(dy),
        mx: round1(mx),
        my: round1(my),
        dur: round1(2.2 + rand() * 3.6),
        delay: round1(-rand() * 6),
      });
    }
  }
  return dots;
}
