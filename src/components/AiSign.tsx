"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { LOGO_MARK_D } from "@/lib/logomark";

/**
 * Das KI-Zeichen (13.12.2026, Stefan: „Das Stundello-Logo oben im Header
 * kommt nur dann und wird animiert, groß, und geht da hin; einzelne Punkte
 * setzen sich rund zusammen — wenn man Plus oder Ultra hat und die KI
 * greift. Das ist das Zeichen dann.")
 *
 *  - Jeder POST an /api/ai/* zählt als „die KI greift" (ein Wächter um
 *    fetch, einmal installiert).
 *  - Mit Plus/Ultra erscheint das S-Zeichen groß in der Mitte: Punkte
 *    kreisen auf einem Ring und setzen sich zum Logo zusammen, dann fliegt
 *    es an seinen Platz neben dem Profilbild (Anker data-ai-anchor).
 *  - Dort bleibt es klein, solange die KI arbeitet, und zerfällt danach
 *    wieder in Punkte. Ohne bezahlten Tarif erscheint nichts.
 */
const STILL_LOGO = Boolean(1);
const START = "schifta:ai-start";
const END = "schifta:ai-end";
const DOCK = "schifta:ai-dock";

let installed = false;
let running = 0;
function installWatch() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const orig = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method || (typeof input === "object" && "method" in input ? input.method : "GET") || "GET").toUpperCase();
    const isAi = method === "POST" && /\/api\/ai\//.test(url) && !/\/api\/ai\/usage/.test(url);
    if (!isAi) return orig(input, init);
    running += 1;
    if (running === 1) window.dispatchEvent(new Event(START));
    return orig(input, init).finally(() => {
      running = Math.max(0, running - 1);
      if (running === 0) window.dispatchEvent(new Event(END));
    });
  };
}

/* ---------- Punkte des Logos (einmal berechnet) ---------- */
type P = { x: number; y: number };
let cached: P[] | null = null;
function logoPoints(): P[] {
  if (cached) return cached;
  const W = 200;
  const H = 130;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) return (cached = []);
  ctx.scale(W / 1000, H / 647.6);
  ctx.fill(new Path2D(LOGO_MARK_D));
  const data = ctx.getImageData(0, 0, W, H).data;
  const out: P[] = [];
  const step = 6;
  for (let y = 2; y < H; y += step) {
    for (let x = 2 + ((y / step) % 2) * (step / 2); x < W; x += step) {
      if (data[(Math.round(y) * W + Math.round(x)) * 4 + 3] > 120) out.push({ x: (x - W / 2) / (W / 2), y: (y - H / 2) / (W / 2) });
    }
  }
  return (cached = out);
}

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/** Das Zeichen aus Punkten. mode: assemble (Ring → Logo), idle, scatter. */
function DotsLogo({ size, mode, color }: { size: number; mode: "assemble" | "idle" | "scatter"; color?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = size * dpr;
    cv.height = size * dpr;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const pts = logoPoints();
    const n = pts.length;
    const seeds = pts.map((_, i) => ({ a: (i / n) * Math.PI * 2, d: ((i * 37) % n) / n, j: ((i * 13) % 7) / 7 }));
    const ink = color || getComputedStyle(document.documentElement).getPropertyValue("--color-primary").trim() || "#1a1916";
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    const half = size / 2;
    const r = size * 0.42;
    const dot = Math.max(1.1, size / 95);
    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = ink;
      for (let i = 0; i < n; i++) {
        const s = seeds[i];
        const lx = half + pts[i].x * r;
        const ly = half + pts[i].y * r;
        let x = lx;
        let y = ly;
        let a = 1;
        if (mode === "assemble" && !reduce) {
          const spin = s.a + t * 2.2;
          const rx = half + Math.cos(spin) * r * 1.05;
          const ry = half + Math.sin(spin) * r * 1.05;
          const k = ease((t - 0.35 - s.d * 0.55) / 0.75);
          x = rx + (lx - rx) * k;
          y = ry + (ly - ry) * k;
          a = 0.35 + 0.65 * k;
        } else if (mode === "scatter" && !reduce) {
          const k = ease(t / 0.8);
          const dx = pts[i].x || 0.001;
          const dy = pts[i].y || 0.001;
          const len = Math.hypot(dx, dy);
          x = lx + (dx / len) * r * 0.9 * k * (0.6 + s.j);
          y = ly + (dy / len) * r * 0.9 * k * (0.6 + s.j);
          a = 1 - k;
        } else {
          a = 1;
        }
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(x, y, dot * (0.85 + s.j * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // immer Standbild (kein Weiterzeichnen)
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size, mode, color]);
  return <canvas ref={ref} style={{ width: size, height: size, display: "block" }} aria-hidden />;
}

function visibleAnchor(): DOMRect | null {
  const list = [...document.querySelectorAll<HTMLElement>("[data-ai-anchor]")];
  for (const el of list) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && el.offsetParent !== null) return r;
  }
  return null;
}

/** Bühne: groß in der Mitte zusammensetzen, dann an den Anker fliegen. */
export function AiSignHost({ paid }: { paid: boolean }) {
  const [stage, setStage] = useState<"off" | "center" | "fly">("off");
  const [fly, setFly] = useState<{ x: number; y: number; s: number } | null>(null);
  const docked = useRef(false);
  const paidRef = useRef(paid);
  paidRef.current = paid;

  useEffect(() => {
    installWatch();
    let timers: number[] = [];
    const clear = () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers = [];
    };
    const onStart = () => {
      if (!paidRef.current) return;
      clear();
      if (docked.current) {
        window.dispatchEvent(new CustomEvent(DOCK, { detail: "busy" }));
        return;
      }
      setFly(null);
      setStage("center");
      timers.push(
        window.setTimeout(() => {
          const a = visibleAnchor();
          const big = 180;
          if (a) {
            setFly({
              x: a.left + a.width / 2 - window.innerWidth / 2,
              y: a.top + a.height / 2 - window.innerHeight / 2,
              s: Math.max(a.width, 30) / big,
            });
          } else setFly({ x: 0, y: -window.innerHeight / 2 + 40, s: 0.18 });
          setStage("fly");
        }, 1750),
        window.setTimeout(() => {
          setStage("off");
          docked.current = true;
          window.dispatchEvent(new CustomEvent(DOCK, { detail: running > 0 ? "busy" : "rest" }));
        }, 2500),
      );
    };
    const onEnd = () => {
      if (!paidRef.current) return;
      timers.push(
        window.setTimeout(() => {
          if (running > 0) return;
          docked.current = false;
          window.dispatchEvent(new CustomEvent(DOCK, { detail: "leave" }));
        }, 5000),
      );
    };
    window.addEventListener(START, onStart);
    window.addEventListener(END, onEnd);
    return () => {
      clear();
      window.removeEventListener(START, onStart);
      window.removeEventListener(END, onEnd);
    };
  }, []);

  // Stefan, 18.12.2026: Das Logo wird nie animiert, es bleibt ruhig an seinem Platz.
  if (STILL_LOGO || stage === "off" || typeof document === "undefined") return null;
  return createPortal(
    <div className={`ais-stage ${stage === "fly" ? "is-fly" : ""}`} aria-hidden>
      <div
        className="ais-mark"
        style={fly && stage === "fly" ? { transform: `translate(${fly.x}px, ${fly.y}px) scale(${fly.s})` } : undefined}
      >
        <DotsLogo size={180} mode="assemble" />
      </div>
    </div>,
    document.body,
  );
}

/** Platz neben dem Profilbild: zeigt das Zeichen, solange die KI greift. */
export function AiSignDock({ size = 32, children, collapse, rest, here }: { size?: number; /** Eigenes Zeichen, solange die KI arbeitet (Header: Nello-Iris). */ here?: ReactNode; children?: ReactNode; /** Ohne Iris nur so viel Breite belegen (Header) — sonst immer size. */ collapse?: number; /** Iris ruht dauerhaft im Dock (Plus/Ultra), auch ohne laufende KI. */ rest?: boolean }) {
  const [state, setState] = useState<"none" | "here" | "leave">("none");
  useEffect(() => {
    let t = 0;
    const on = (e: Event) => {
      const d = String((e as CustomEvent).detail || "");
      window.clearTimeout(t);
      if (d === "leave") {
        setState("leave");
        t = window.setTimeout(() => setState("none"), 900);
      } else setState("here");
    };
    window.addEventListener(DOCK, on);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener(DOCK, on);
    };
  }, []);
  return (
    <span
      data-ai-anchor
      className="relative inline-grid shrink-0 place-items-center"
      style={{
        width: collapse !== undefined && state === "none" && !rest ? collapse : size,
        height: size,
        transition: collapse !== undefined ? "width 360ms cubic-bezier(.32,.72,0,1)" : undefined,
      }}
    >
      {state === "none" && !rest
        ? children
        : here && state === "here"
          ? here
          : here
            ? children
            : <DotsLogo size={size} mode="idle" />}
    </span>
  );
}
