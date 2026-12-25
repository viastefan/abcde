"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Konnektoren-Bühne (Stefan, 25.12.2026: „die Linien richtig verbinden, dort ist nur eine"): von jedem KI-Programm
 * läuft eine eigene Linie in den Stundello-Kasten. Die Wege werden aus der echten Lage der Kacheln gerechnet,
 * deshalb stimmen sie auch, wenn die Kacheln am Handy in zwei Reihen stehen.
 */
export default function KonLinien() {
  const ref = useRef<SVGSVGElement>(null);
  const [wege, setWege] = useState<string[]>([]);
  const [mass, setMass] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const svg = ref.current, box = svg?.parentElement;
    if (!svg || !box) return;
    const rechne = () => {
      const b = box.getBoundingClientRect();
      const ziel = box.querySelector(".kon-mitte")?.getBoundingClientRect();
      if (!ziel || !b.width) return;
      const zx = ziel.left + ziel.width / 2 - b.left, zy = ziel.top - b.top;
      const logos = [...box.querySelectorAll<HTMLElement>(".kon-logo")].map((e) => e.getBoundingClientRect());
      const unten = Math.max(...logos.map((r) => r.bottom)) - b.top;
      const knick = unten + (zy - unten) * 0.5;
      setMass({ w: b.width, h: b.height });
      setWege(logos.map((r) => {
        const x = r.left + r.width / 2 - b.left, y = r.bottom - b.top;
        // Erst gerade nach unten bis zur gemeinsamen Höhe, dann in weichem Bogen zur Mitte.
        return `M${x.toFixed(1)} ${y.toFixed(1)} L${x.toFixed(1)} ${Math.max(y, knick - 14).toFixed(1)} C${x.toFixed(1)} ${(knick + 10).toFixed(1)} ${zx.toFixed(1)} ${(knick - 6).toFixed(1)} ${zx.toFixed(1)} ${zy.toFixed(1)}`;
      }));
    };
    rechne();
    const ro = new ResizeObserver(rechne);
    ro.observe(box);
    const t = window.setTimeout(rechne, 900); // nach der Einblend-Bewegung der Kacheln
    return () => { ro.disconnect(); window.clearTimeout(t); };
  }, []);
  return (
    <svg ref={ref} className="kon-wege" viewBox={`0 0 ${mass.w || 1} ${mass.h || 1}`} width={mass.w || undefined} height={mass.h || undefined} aria-hidden focusable="false">
      {wege.map((d, i) => (
        <g key={i}>
          <path d={d} className="kon-weg" />
          <path d={d} className="kon-puls" pathLength={1} style={{ animationDelay: `${i * 0.35}s` }} />
        </g>
      ))}
    </svg>
  );
}
