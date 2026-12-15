"use client";

/**
 * Das Objekt als 3D-Haus (Stefan, 15.12.2026, „Rundgang fast schon 3D-artig"):
 * ein Quader in der Farbe des Objekts, die Fassade trägt sein Foto. Dreht sich
 * ruhig, folgt dem Finger. Jeder Punkt des Rundgangs erscheint als Nadel daran.
 * Reines CSS-3D, damit es auf jedem Handy flüssig bleibt.
 */
import { useEffect, useRef } from "react";
import { useSiteLook } from "@/lib/site-look";
import type { WalkCategory } from "@/lib/types";

export type ModelPin = { id: string; category: WalkCategory };
const golden = 0.61803398875;

export default function SiteModel3D({ name, pins = [], size = 220, active = true, onPin }: { name: string; pins?: ModelPin[]; size?: number; active?: boolean; onPin?: (id: string) => void }) {
  const look = useSiteLook(name || undefined);
  const box = useRef<HTMLDivElement>(null);
  const turn = useRef({ a: -32, v: 0, x: 0, down: false });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = turn.current;
      if (!s.down) {
        s.a += (s.v + (active && !still ? 9 : 0)) * dt;
        s.v *= Math.exp(-dt * 2.2);
      }
      el.style.transform = `rotateX(-20deg) rotateY(${s.a}deg)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  const floors = 4;
  const windows = (cols: number) => (
    <span className="sm3-win" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${floors}, 1fr)` }} aria-hidden>
      {Array.from({ length: cols * floors }, (_, i) => <i key={i} className={(i * 7) % 5 === 0 ? "is-lit" : ""} />)}
    </span>
  );
  return (
    <div
      className="sm3"
      role="img"
      aria-label={name}
      style={{ ["--s" as string]: `${size}px`, ["--obj" as string]: look.color }}
      onPointerDown={(e) => { turn.current.down = true; turn.current.x = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => {
        const s = turn.current;
        if (!s.down) return;
        const d = e.clientX - s.x;
        s.x = e.clientX;
        s.a += d * 0.5;
        s.v = d * 24;
      }}
      onPointerUp={() => { turn.current.down = false; }}
      onPointerCancel={() => { turn.current.down = false; }}
    >
      <div className="sm3-floor" aria-hidden />
      <div ref={box} className="sm3-box">
        <span className="sm3-f is-front">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {look.imageUrl ? <img src={look.imageUrl} alt="" draggable={false} /> : windows(5)}
        </span>
        <span className="sm3-f is-back">{windows(5)}</span>
        <span className="sm3-f is-left">{windows(3)}</span>
        <span className="sm3-f is-right">{windows(3)}</span>
        <span className="sm3-f is-top"><i /></span>
        <span className="sm3-f is-base" />
        {pins.map((p, i) => {
          // Gleichmäßig um das Haus verteilt, neue Punkte wandern nach oben.
          const side = i % 4;
          const along = ((i * golden) % 1) * 0.7 - 0.35;
          const up = ((i * 0.37) % 1) * 0.62 - 0.28;
          return (
            <button
              key={p.id}
              type="button"
              className={`sm3-pin is-${p.category}`}
              onClick={(e) => { e.stopPropagation(); onPin?.(p.id); }}
              style={{ transform: `rotateY(${side * 90}deg) translate3d(calc(var(--s) * ${along * (side % 2 ? 0.62 : 1)}), calc(var(--s) * ${up * 0.8}), calc(var(--s) * ${side % 2 ? 0.5 : 0.31} + 5px))` }}
              aria-label={p.category}
            />
          );
        })}
      </div>
    </div>
  );
}
