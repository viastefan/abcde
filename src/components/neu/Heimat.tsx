"use client";

import { useEffect, useRef, useState } from "react";
import DachMap from "@/components/DachMap";
import { SFlach } from "@/components/Logo";
import { useInView } from "@/components/site/useInView";
import { BAYERN, FRANKFURT, Landschaft, STAEDTE, lage, type Blick } from "@/lib/landschaft";
import s from "./heimat.module.css";

export type Halt = { art: "bayern" | "dach" | "frankfurt" | "zahl" | "marke"; wort: string; dazu: string };
const FORM = { bayern: 0, dach: 0, frankfurt: 0, zahl: 1, marke: 2 } as const, HALT = 5200;
const klemm = (x: number) => Math.max(0, Math.min(1, x)), weich = (x: number) => { const v = klemm(x); return v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2; };

/** Wie die Landschaft bei jedem Halt steht: worauf der Blick liegt, wie groß, wie gekippt und gedreht. */
function blick(art: Halt["art"], w: number, h: number): Blick {
  const klein = w < 720, g = klein ? Math.min(w * 0.62, h * 0.4) : Math.min(h * 0.62, w * 0.34), x = klein ? w * 0.5 : w * 0.655, y = klein ? h * 0.4 : h * 0.5;
  if (art === "bayern") return { fokus: [BAYERN[0] - 0.12, BAYERN[1] + 0.12], gross: g * 1.5, mitte: [x, y], dreh: [0.42, 0.98, 0] };
  if (art === "dach") return { fokus: [0, 0.02], gross: g * (klein ? 0.92 : 0.88), mitte: [klein ? x : w * 0.72, y], dreh: [-0.2, 0.74, 0] };
  if (art === "frankfurt") return { fokus: [FRANKFURT[0] + 0.16, FRANKFURT[1] - 0.02], gross: g * 1.42, mitte: [klein ? x : w * 0.72, klein ? y : h * 0.46], dreh: [-0.62, 1, 0] };
  if (art === "zahl") return { fokus: [0, 0], gross: klein ? w * 0.585 : Math.min(w * 0.56, h * 1.08), mitte: [w * 0.5, klein ? h * 0.42 : h * 0.46], dreh: [0, 0.1, 0] };
  return { fokus: [0, 0], gross: klein ? h * 0.3 : h * 0.46, mitte: [x, klein ? h * 0.4 : h * 0.5], dreh: [0, 0.05, 0] };
}
const zwischen = (a: Blick, b: Blick, e: number): Blick => { const m = (x: number, y: number) => x + (y - x) * e; return { fokus: [m(a.fokus[0], b.fokus[0]), m(a.fokus[1], b.fokus[1])], gross: m(a.gross, b.gross), mitte: [m(a.mitte[0], b.mitte[0]), m(a.mitte[1], b.mitte[1])], dreh: [m(a.dreh[0], b.dreh[0]), m(a.dreh[1], b.dreh[1]), m(a.dreh[2], b.dreh[2])] }; };

/**
 * Kopfbühne von /unternehmen (Stefan, 31.12.2026: „mach das außergewöhnlich“): eine Landschaft aus fast zweitausend Punkten. Aus Bayern laufen Wellen hindurch, Bögen fliegen in den ganzen DACH-Raum und wieder nach Frankfurt,
 * dann heben die Punkte ab und werden zur Jahreszahl (2027; Stefan, 02.01.2027) und zum S. Sie folgt der Maus, die Punkte unter ihr heben sich. Antippen der Striche wechselt den Halt. Ohne Grafikkarte steht die flache Punktkarte da.
 */
export default function Heimat({ halte }: { halte: Halt[] }) {
  const { ref, visible } = useInView<HTMLDivElement>(0.3), cv = useRef<HTMLCanvasElement>(null), schilder = useRef<HTMLDivElement>(null);
  const [an, setAn] = useState(0), [hand, setHand] = useState(false), [flach, setFlach] = useState(false), jetzt = useRef(0), wechsel = useRef<() => void>(() => {});
  useEffect(() => { jetzt.current = an; wechsel.current(); }, [an]);
  useEffect(() => { if (!visible || hand || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; const w = setTimeout(() => setAn((a) => (a + 1) % halte.length), HALT); return () => clearTimeout(w); }, [visible, hand, an, halte.length]);

  useEffect(() => {
    const c = cv.current!, feld = ref.current!, S = [...schilder.current!.children] as HTMLElement[], ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let land: Landschaft | null = null, aus = false, bild = 0, vorher = 0, t = 0, sicht = false, w = 1, h = 1, dpr = 1;
    let art = halte[0].art, von = 0, nach = 0, ab = -9, start: Blick | null = null, letzter: Blick | null = null, hinaus = 0, herein = 0, hz = 0, rz = 0, naechste = 0.4;
    const wellen: [number, number, number, number][] = [], zahl = STAEDTE.map(() => 0), zurueck = STAEDTE.map(() => 0), maus = { x: -999, y: -999, a: 0, ziel: 0, nx: 0, ny: 0, gx: 0, gy: 0 };
    const welle = (o: [number, number], kraft: number) => { wellen.unshift([o[0], o[1], t, kraft]); wellen.length = Math.min(10, wellen.length); };
    const messen = () => { w = c.clientWidth || 1; h = c.clientHeight || 1; dpr = Math.min(2, window.devicePixelRatio || 1); const a = Math.round(w * dpr), b = Math.round(h * dpr); if (c.width !== a || c.height !== b) { c.width = a; c.height = b; } };
    const malen = () => {
      if (!land) return;
      const ziel = blick(art, w, h), e = ruhig ? 1 : weich((t - ab) / 2.3), b = start && e < 1 ? zwischen(start, ziel, e) : ziel, frei = FORM[art] ? 1 : 0;
      letzter = b;
      const sicht2: Blick = { ...b, dreh: [b.dreh[0] + (1 - frei) * (0.05 * Math.sin(t * 0.22) + maus.gx * 0.16), b.dreh[1] - maus.gy * 0.08, b.dreh[2] + frei * (0.3 * Math.sin(t * 0.55) + maus.gx * 0.4)] };
      const p: number[] = []; for (let i = 0; i < 10; i++) { const x = wellen[i]; p.push(...(x ? [x[0], x[1], t - x[2] + 0.001, x[3]] : [0, 0, 0, 0])); }
      land.malen({ w, h, dpr, t, blick: sicht2, von, nach, m: ruhig ? 1 : klemm((t - ab) / 2.5), maus: [maus.x, maus.y, maus.a], puls: p, hinaus, herein, zeitHinaus: hz, zeitHerein: rz });
      // Schilder stehen über ihrem Ort in der Landschaft: erst die beiden Kacheln, dann die Städte.
      [BAYERN, FRANKFURT, ...STAEDTE.map((x) => x[1])].forEach((o, i) => {
        const [x, y] = lage(o, 0, sicht2), da = i === 0 ? (art === "bayern" || art === "dach") : i === 1 ? art === "frankfurt" : art === "dach" && STAEDTE[i - 2][0] !== "Frankfurt" || (art === "dach" && i > 1);
        S[i].style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; S[i].toggleAttribute("data-da", da && (ruhig || t - ab > (i > 1 ? 1.5 + i * 0.14 : 1.1)));
      });
    };
    const lauf = (z: number) => {
      const dt = Math.max(0, Math.min(0.05, (z - vorher) / 1000)); vorher = z; t += dt;
      const f = 1 - Math.exp(-dt * 4); maus.a += (maus.ziel - maus.a) * f; maus.gx += (maus.nx - maus.gx) * f; maus.gy += (maus.ny - maus.gy) * f;
      hinaus += ((art === "dach" && t - ab > 0.7 ? 1 : 0) - hinaus) * f; herein += ((art === "frankfurt" && t - ab > 0.7 ? 1 : 0) - herein) * f; hz += dt; rz += dt;
      if (!FORM[art] && t > naechste) { welle(art === "frankfurt" ? FRANKFURT : BAYERN, art === "bayern" ? 1 : 0.6); naechste = t + (art === "bayern" ? 1.9 : 3.2); }
      STAEDTE.forEach(([, o], i) => { const a = Landschaft.ankunft(i, hz), b = Landschaft.ankunft(i, rz); if (a > zahl[i]) { zahl[i] = a; if (hinaus > 0.4) welle(o, 0.42); } if (b > zurueck[i]) { zurueck[i] = b; if (herein > 0.4) welle(FRANKFURT, 0.34); } });
      malen(); bild = requestAnimationFrame(lauf);
    };
    const schalten = () => { cancelAnimationFrame(bild); if (aus || !land) return; if (ruhig || !sicht || document.hidden) { malen(); return; } vorher = performance.now(); bild = requestAnimationFrame(lauf); };
    wechsel.current = () => {
      const n = halte[jetzt.current].art; if (n === art) return;
      start = letzter; von = klemm((t - ab) / 2.5) > 0.5 ? nach : von; nach = FORM[n]; art = n; ab = t; naechste = t + 1.2;
      if (n === "dach") { hz = ruhig ? 3 : -0.9; zahl.fill(0); hinaus = ruhig ? 1 : 0; } else if (ruhig) hinaus = 0;
      if (n === "frankfurt") { rz = ruhig ? 3 : -0.9; zurueck.fill(0); herein = ruhig ? 1 : 0; } else if (ruhig) herein = 0;
      if (ruhig) malen();
    };
    const zeigen = (e: PointerEvent) => { if (e.pointerType === "touch") return; const r = c.getBoundingClientRect(); maus.x = e.clientX - r.left; maus.y = e.clientY - r.top; maus.nx = (maus.x / r.width) * 2 - 1; maus.ny = (maus.y / r.height) * 2 - 1; maus.ziel = 1; }, fort = () => { maus.ziel = 0; maus.nx = maus.ny = 0; };
    const ro = new ResizeObserver(() => { messen(); malen(); }), io = new IntersectionObserver(([e]) => { sicht = e.isIntersecting; schalten(); }), verloren = (e: Event) => { e.preventDefault(); cancelAnimationFrame(bild); land = null; setFlach(true); };
    document.fonts.ready.then(() => {
      if (aus) return; messen(); land = Landschaft.auf(c, getComputedStyle(document.body).fontFamily); if (!land) { setFlach(true); return; }
      c.dataset.da = "1"; ro.observe(c); io.observe(c); schalten();
    });
    feld.addEventListener("pointermove", zeigen, { passive: true }); feld.addEventListener("pointerleave", fort); document.addEventListener("visibilitychange", schalten); c.addEventListener("webglcontextlost", verloren);
    return () => { aus = true; cancelAnimationFrame(bild); ro.disconnect(); io.disconnect(); c.removeEventListener("webglcontextlost", verloren); feld.removeEventListener("pointermove", zeigen); feld.removeEventListener("pointerleave", fort); document.removeEventListener("visibilitychange", schalten); land?.weg(); land = null; wechsel.current = () => {}; };
  }, [halte, ref]);

  return (
    <div ref={ref} className={s.heimat} data-art={halte[an].art}>
      {flach ? <div className={s.karte} aria-hidden><div className="site-scope"><DachMap /></div></div> : <canvas ref={cv} className={s.land} aria-hidden />}
      <div ref={schilder} className={s.schilder} aria-hidden hidden={flach}>
        <span className={s.kachel}><i><SFlach /></i></span>
        <span className={s.kachel}><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 11V8a4 4 0 0 1 8 0v3" /><rect x="5" y="11" width="14" height="9.500" rx="3" /></svg></i></span>
        {STAEDTE.map(([n]) => <span key={n} className={s.stadt}><b>{n}</b></span>)}
      </div>
      <div className={s.worte}>{halte.map((x, i) => <p key={x.wort} data-an={i === an || undefined} data-zahl={x.art === "zahl" || undefined}><b>{x.wort}</b><span>{x.dazu}</span></p>)}</div>
      <div className={s.punkte}>{halte.map((x, i) => <button key={x.wort} type="button" aria-label={`${x.wort}: ${x.dazu}`} aria-pressed={i === an} onClick={() => { setHand(true); setAn(i); }}><i key={`${an}${visible}`} data-lauf={(i === an && visible && !hand) || undefined} /></button>)}</div>
    </div>
  );
}
