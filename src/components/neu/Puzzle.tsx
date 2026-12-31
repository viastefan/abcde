"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { SFlach } from "@/components/Logo";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import s from "./ki.module.css";

/** Stundello in der Mitte, die KI-Werkzeuge stecken als Puzzleteile daran (Stefan, 30.12.2026). Die Teile rasten nacheinander ein, sobald man sie sieht. Rein gezeichnet, leere Teile sind Glas. */
const FELD: (BrandId | "stundello" | null)[][] = [[null, "openai", "cursor"], ["claude", "stundello", "gemini"], ["meta", "mcp", null]];
const FARBE: Partial<Record<BrandId, string>> = { claude: "#d97757", openai: "#141414", meta: "#0866ff", cursor: "#141414", gemini: "#7d6bd6", mcp: "#141414" };
/** Eine Kante von links nach rechts; `z` 1 hat die Nase nach außen, -1 die Kerbe, 0 ist gerade. */
const KANTE = [[37, 0], [42, 0], [44.5, -3.5], [41.5, -9], [36.5, -18], [42, -25], [50, -25], [58, -25], [63.5, -18], [58.5, -9], [55.5, -3.5], [58, 0], [63, 0], [100, 0]];
const naht = (r: number, c: number) => ((r + c) % 2 ? 1 : -1);

function form(r: number, c: number) {
  const z = [r === 0 ? 0 : -naht(r - 1, c), c === 2 ? 0 : naht(r, c + 1), r === 2 ? 0 : naht(r, c), c === 0 ? 0 : -naht(r, c)];
  const dreh = (x: number, y: number, k: number) => (k === 0 ? [x, y] : k === 1 ? [100 - y, x] : k === 2 ? [100 - x, 100 - y] : [y, 100 - x]).map((n) => +n.toFixed(2)).join(" ");
  let d = "";
  for (let k = 0; k < 4; k++) {
    const vor = z[(k + 3) % 4], nach = z[(k + 1) % 4], a = !z[k] && !vor ? 22 : 0, b = !z[k] && !nach ? 22 : 0;
    d += k ? "" : `M${dreh(a, 0, 0)}`;
    if (!z[k]) d += `L${dreh(100 - b, 0, k)}`;
    else { const p = KANTE.map(([x, y]) => dreh(x, y * z[k], k)); d += `L${p[0]}C${p[1]},${p[2]},${p[3]}C${p[4]},${p[5]},${p[6]}C${p[7]},${p[8]},${p[9]}C${p[10]},${p[11]},${p[12]}L${p[13]}`; }
    if (b) d += `Q${dreh(100, 0, k)},${dreh(100, 22, k)}`;
  }
  return d + "Z";
}

export default function Puzzle() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.current?.setAttribute("data-an", ""); io.disconnect(); } }, { threshold: 0.45 });
    io.observe(el.current!);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={el} className={s.puzzle} aria-hidden>
      {FELD.flatMap((reihe, r) => reihe.map((id, c) => (
        <span key={`${r}${c}`} data-art={id === "stundello" ? "s" : id ? "ki" : "glas"} style={{ left: `${c * 100 / 3}%`, top: `${r * 100 / 3}%`, "--x": c - 1, "--y": r - 1, "--n": id === "stundello" ? 0 : [3, 1, 6, 2, 0, 4, 7, 5, 8][r * 3 + c] } as CSSProperties}>
          <svg viewBox="-30 -30 160 160"><path d={form(r, c)} /></svg>
          {id === "stundello" ? <SFlach /> : id && <i style={{ color: FARBE[id] }}><BrandLogo id={id} size={30} /></i>}
        </span>
      )))}
    </div>
  );
}
