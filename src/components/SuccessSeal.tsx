"use client";

import { useMemo } from "react";

/**
 * Erfolgs-Siegel aus Punkten (14.12.2026, Stefan: „Haken animieren,
 * geil, in diesen Punkten"). Ablauf in ~1,6 s:
 *  1. Punkte fliegen aus allen Richtungen herein und setzen sich, von
 *     innen nach außen, zu einer runden Scheibe (Punkt-Raster).
 *  2. Die Scheibe atmet einmal (wird kurz größer, Punkte wachsen).
 *  3. Der Haken setzt sich Punkt für Punkt entlang seiner Linie, dann
 *     zieht sich eine weiche Linie darüber.
 *  4. Ein Lichtring läuft einmal nach außen.
 * Primär-Blau, kein Grün. Bei „Bewegung reduzieren" steht alles still.
 */

type Dot = { x: number; y: number; dx: number; dy: number; d: number };

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const GAP = 6.4;
const R = 46;

// Konzentrische Punktringe: perfekt runde Kante, ruhiges Muster.
function discDots(): Dot[] {
  const r = rand(7);
  const out: Dot[] = [{ x: 50, y: 50, dx: 0, dy: -60, d: 0 }];
  for (let k = 1; k * GAP <= R; k++) {
    const rad = k * GAP;
    const n = Math.round((2 * Math.PI * rad) / GAP);
    const off = r() * Math.PI;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2;
      const ang = a + (r() - 0.5) * 1.4;
      const far = 40 + r() * 70;
      out.push({
        x: 50 + Math.cos(a) * rad,
        y: 50 + Math.sin(a) * rad,
        dx: Math.cos(ang) * far,
        dy: Math.sin(ang) * far,
        d: Math.round(rad * 9 + r() * 120),
      });
    }
  }
  return out;
}

const CHECK: [number, number][] = [
  [29, 51],
  [43, 65],
  [71, 36],
];

function checkDots(): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < CHECK.length - 1; i++) {
    const [ax, ay] = CHECK[i];
    const [bx, by] = CHECK[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 4.6));
    for (let k = 0; k < n; k++) pts.push({ x: ax + ((bx - ax) * k) / n, y: ay + ((by - ay) * k) / n });
  }
  pts.push({ x: CHECK[2][0], y: CHECK[2][1] });
  return pts;
}

export default function SuccessSeal({ size = 72, className = "" }: { size?: number; className?: string }) {
  const dots = useMemo(discDots, []);
  const check = useMemo(checkDots, []);
  const box = size * 1.5;
  return (
    <span className={`ss relative inline-grid place-items-center ${className}`} style={{ width: box, height: box }} aria-hidden>
      <span className="ss-wave" />
      <span className="ss-wave ss-wave2" />
      <svg className="ss-svg relative" width={size * 1.12} height={size * 1.12} viewBox="0 0 100 100" overflow="visible">
        <g className="ss-disc">
          {dots.map((p, i) => (
            <circle
              key={i}
              className="ss-dot"
              cx={p.x}
              cy={p.y}
              r={2.05}
              style={{ ["--dx" as string]: `${p.dx}px`, ["--dy" as string]: `${p.dy}px`, animationDelay: `${p.d}ms` }}
            />
          ))}
        </g>
        <g className="ss-check">
          {check.map((p, i) => (
            <circle key={i} className="ss-cdot" cx={p.x} cy={p.y} r={3.9} style={{ animationDelay: `${880 + i * 34}ms` }} />
          ))}
          <path
            className="ss-cline"
            d={`M${CHECK.map((p) => p.join(" ")).join(" L")}`}
            fill="none"
            strokeWidth="8.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
          />
        </g>
      </svg>
    </span>
  );
}
