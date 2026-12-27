"use client";

import { useEffect, useRef } from "react";
import { OrbSim, paintOrb, type OrbMode } from "@/lib/orb";

/**
 * Nello: eine Kugel aus flüssigem Glas (Stefan, 26.12.2026, 22:25: „nimm statt Aven mit Gitter für Stundello diese Orb her"). Ersetzt die
 * Punktkugel überall, in der App und auf der Website. Die Rechnung steht in lib/orb.ts, dieselbe auf iPhone und Android (`NelloOrb`).
 * Was Nello tut, sieht man am Licht: Zuhören zieht Ringe nach innen, Denken dreht zwei Arme, Suchen schickt einen Lichtpunkt umher,
 * Erstellen wickelt Linien auf, Sprechen drückt Wellen nach außen.
 */
export type IrisState = "idle" | "calm" | "thinking" | "analyzing" | "reasoning" | "generating" | "speaking" | "listening" | "complete";
/** Früher der Farbton der Punkte. Die Kugel hat überall dieselben Farben; die Angabe darf stehen bleiben. */
export type IrisTone = "blau" | "violett" | "weiss" | "grau" | "farben";

const MODE: Record<IrisState, OrbMode> = {
  idle: "idle", calm: "idle", complete: "idle", thinking: "thinking", reasoning: "thinking", analyzing: "searching", generating: "creating", speaking: "speaking", listening: "listening",
};

/** Ein Takt für alle Kugeln der Seite. */
const live = new Set<(now: number) => void>();
let raf = 0;
const tick = (now: number) => { live.forEach((f) => f(now)); raf = live.size ? requestAnimationFrame(tick) : 0; };
const join = (f: (now: number) => void) => { live.add(f); if (!raf) raf = requestAnimationFrame(tick); return () => { live.delete(f); }; };

export default function Iris({
  state = "idle",
  size = 34,
  level = 0,
  blast,
  still = false,
  className = "",
}: {
  state?: IrisState;
  size?: number;
  /** Stimmpegel 0..1, sonst schwingt sie von selbst. */
  level?: number;
  /** Zähler: bei jeder Erhöhung pulst die Kugel einmal kräftig. */
  blast?: number;
  /** Immer ruhig: ein Standbild ohne jede Bewegung (Stefan, 18.12.2026: Logo im Header nie animieren). */
  still?: boolean;
  className?: string;
  /** Aus der Zeit der Punktkugel, ohne Wirkung: Wörter und Formen aus Punkten gibt es mit der Kugel nicht mehr. */
  spell?: string | null;
  calm?: boolean;
  tone?: IrisTone;
  mini?: boolean;
  mono?: boolean;
  flow?: boolean;
  auftakt?: boolean;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const now = useRef({ state, level, blast });
  now.current = { state, level, blast };
  const redraw = useRef<(() => void) | null>(null);

  useEffect(() => {
    const canvas = cv.current, wrap = box.current, ctx = canvas?.getContext("2d");
    if (!canvas || !wrap || !ctx) return;
    // Klein doppelt fein rechnen, groß nie feiner als nötig.
    const px = Math.round(Math.min(560, Math.max(72, size * Math.min(2, window.devicePixelRatio || 1))));
    canvas.width = canvas.height = Math.round(px * 1.3);
    const sim = new OrbSim(MODE[now.current.state]);
    const dark = () => document.documentElement.classList.contains("dark");
    const draw = () => { if (paintOrb(ctx, px, sim, dark())) wrap.classList.add("is-on"); };
    const seen = new MutationObserver(draw);
    seen.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    redraw.current = () => { sim.still(MODE[now.current.state], now.current.state === "complete"); draw(); };
    draw();
    if (still || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => { redraw.current = null; seen.disconnect(); };
    redraw.current = null;
    let last = 0, on = true, kicked = now.current.blast ?? 0;
    const gap = size < 60 ? 1000 / 31 : 0;
    const leave = join((t) => {
      if (!on || document.hidden || t - last < gap) return;
      const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016);
      last = t;
      const b = now.current.blast ?? 0;
      if (b !== kicked) { if (b > kicked) sim.kick = 1; kicked = b; }
      sim.step(dt, MODE[now.current.state], now.current.level, now.current.state === "complete");
      draw();
    });
    const io = new IntersectionObserver((e) => { on = e[0]?.isIntersecting ?? true; }, { threshold: 0.02 });
    io.observe(wrap);
    return () => { leave(); io.disconnect(); seen.disconnect(); };
  }, [size, still]);
  // Ohne Bewegung zeigt das Standbild trotzdem, was Nello gerade tut.
  useEffect(() => redraw.current?.(), [state]);

  return (
    <span ref={box} className={`nello-orb ${size >= 60 ? "is-glas" : ""} ${state === "complete" ? "is-fertig" : ""} ${className}`} style={{ width: size, height: size }} aria-hidden>
      <canvas ref={cv} className="iris-cv" />
    </span>
  );
}
