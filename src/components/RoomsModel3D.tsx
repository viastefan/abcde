"use client";

/**
 * Das Stockwerk von oben in 3D (Stefan, 15.12.2026): jeder Raum ein offener
 * Kasten in der Farbe seiner Priorität, A steht am höchsten. Dreht sich mit dem
 * Finger, ein Tipp öffnet den Raum. Reines CSS-3D wie SiteModel3D.
 */
import { useEffect, useRef } from "react";
import { colorOf, letterOf, type Room } from "@/lib/rooms-data";

type Box = { x: number; y: number; w: number; h: number };
/** Grundriss: wichtige Räume zuerst und größer, Reihen füllen die Fläche ganz aus. */
export function layout(n: number): Box[] {
  if (!n) return [];
  const rows = n <= 2 ? 1 : n <= 6 ? 2 : n <= 12 ? 3 : 4;
  const out: Box[] = [];
  let left = n;
  for (let r = 0; r < rows; r++) {
    const c = Math.max(1, r === rows - 1 ? left : Math.floor(left / (rows - r)));
    const weights = Array.from({ length: c }, (_, i) => 1 + ((c - i + r) % 3) * 0.28);
    const sum = weights.reduce((a, b) => a + b, 0);
    let x = 0;
    for (const w of weights) {
      out.push({ x, y: r / rows, w: w / sum, h: 1 / rows });
      x += w / sum;
    }
    left -= c;
  }
  return out;
}

export default function RoomsModel3D({ rooms, today, size = 300, onRoom }: { rooms: Room[]; today: string; size?: number; onRoom?: (id: string) => void }) {
  const plate = useRef<HTMLDivElement>(null);
  const s = useRef({ a: -34, v: 0, x: 0, down: false, moved: 0 });
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const c = s.current;
      if (!c.down) {
        c.a += c.v * dt;
        c.v *= Math.exp(-dt * 2.4);
      }
      const sway = still || c.moved ? 0 : Math.sin((now - t0) / 2600) * 7;
      if (plate.current) {
        plate.current.style.transform = `rotateX(56deg) rotateZ(${c.a + sway}deg)`;
        // Buchstaben stehen immer aufrecht zum Auge.
        plate.current.style.setProperty("--a", `${-(c.a + sway)}deg`);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const boxes = layout(rooms.length);
  return (
    <div
      className="rm3"
      style={{ ["--s" as string]: `${size}px` }}
      onPointerDown={(e) => { s.current.down = true; s.current.x = e.clientX; s.current.moved = 0; }}
      onPointerMove={(e) => {
        if (!s.current.down) return;
        const d = e.clientX - s.current.x;
        s.current.x = e.clientX;
        s.current.moved += Math.abs(d);
        s.current.a -= d * 0.45;
        s.current.v = -d * 20;
      }}
      onPointerUp={() => { s.current.down = false; }}
      onPointerLeave={() => { s.current.down = false; }}
      onPointerCancel={() => { s.current.down = false; }}
    >
      <div ref={plate} className="rm3-plate">
        {rooms.map((r, i) => {
          const b = boxes[i];
          const done = Boolean(r.done[today]);
          return (
            <button
              key={r.id}
              type="button"
              className={`rm3-room ${done ? "is-done" : ""}`}
              aria-label={`${r.name}, Priorität ${letterOf(i)}${done ? ", erledigt" : ""}`}
              onClick={() => s.current.moved < 8 && onRoom?.(r.id)}
              style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, ["--p" as string]: colorOf(i), ["--h" as string]: `${Math.max(14, 40 - i * 5)}px`, ["--i" as string]: i }}
            >
              <span className="rm3-fl" />
              <span className="rm3-w is-n" /><span className="rm3-w is-s" /><span className="rm3-w is-o" /><span className="rm3-w is-e" />
              <span className="rm3-l">{done ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg> : letterOf(i)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
