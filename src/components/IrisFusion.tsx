"use client";

import { useMemo } from "react";

/**
 * Projekt-Entstehungs-Animation (Stefan, 23:26 Uhr): Statt totem
 * Warten fließen die IRIS-PUNKTE aus einem weiten Schwarm zur Mitte
 * und FUSIONIEREN dort zur Iris — der Moment, in dem das Projekt
 * entsteht. Reines CSS (GPU-Transforms), ~1,9 s, danach übernimmt
 * der Fertig-Zustand. Punkte-Geometrie wie im Logo (Fibonacci-Kugel,
 * projiziert), Startversatz entlang der eigenen Richtung nach außen
 * plus leichte Streuung — so wirkt es wie Zusammenfließen, nicht
 * wie ein starrer Zoom.
 */
export default function IrisFusion({ label }: { label: string }) {
  const dots = useMemo(() => {
    const N = 90;
    const GA = Math.PI * (3 - Math.sqrt(5));
    const yaw = 0.55;
    const pitch = 0.42;
    const out: { x: number; y: number; r: number; o: number; sx: number; sy: number; d: number }[] = [];
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const th = GA * i;
      const x = Math.cos(th) * rad;
      const z = Math.sin(th) * rad;
      const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
      const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
      const y2 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
      const f = (z1 * Math.cos(pitch) + y * Math.sin(pitch) + 1) / 2;
      // Deterministische Streuung (kein Math.random → kein Hydration-Drift).
      const scatter = 1.6 + ((i * 37) % 10) / 6;
      out.push({
        x: x1 * 62,
        y: -y2 * 62,
        r: 2.1 + f * 2.4,
        o: 0.45 + f * 0.55,
        sx: x1 * 62 * scatter + ((i * 53) % 41) - 20,
        sy: -y2 * 62 * scatter + ((i * 29) % 41) - 20,
        d: (i % 12) * 45,
      });
    }
    return out;
  }, []);

  return (
    <div className="flex flex-col items-center py-8" role="status" aria-label={`${label} wird angelegt`}>
      <div className="fusion-stage relative h-[168px] w-[168px]" aria-hidden>
        {dots.map((p, i) => (
          <span
            key={i}
            className="fusion-dot"
            style={
              {
                width: p.r * 2,
                height: p.r * 2,
                opacity: p.o,
                "--fx": `${p.x}px`,
                "--fy": `${p.y}px`,
                "--sx": `${p.sx}px`,
                "--sy": `${p.sy}px`,
                animationDelay: `${p.d}ms`,
              } as React.CSSProperties
            }
          />
        ))}
        <span className="fusion-glow" aria-hidden />
      </div>
      <p className="fusion-label mt-5 text-[17px] font-bold tracking-[-0.02em] text-ink">{label} entsteht …</p>
      <p className="mt-1 text-[13.5px] font-medium text-faint">Die Punkte fügen sich zu deinem Projekt.</p>
    </div>
  );
}
