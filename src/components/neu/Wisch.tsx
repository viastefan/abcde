"use client";

import { useEffect, useRef, useState } from "react";
import { SFlach } from "@/components/Logo";
import { Scheibe, TROPFEN } from "@/lib/scheibe";
import type { SignQr } from "@/lib/signs-qr";
import { Haken } from "./Szenen";
import g from "./seite.module.css";
import s from "./wisch.module.css";

export type Gutschein = { gross: string; dazu: string; fuer: string; taste: string; code: string; href: string; qr: SignQr };
type Tropfen = { x: number; y: number; r: number; v: number; halt: number; w: number };

/**
 * Reinigung (Stefan, 31.12.2026): Die Scheibe ist beschlagen. Wer sie mit Maus oder Finger freiwischt, findet den Gutschein mit QR-Code dahinter; er ist echt (lib/tarif.ts, START_GUTSCHEIN).
 * Zuerst zieht das Tuch von selbst eine Bahn und wartet dann. Wischt niemand, macht es nach ein paar Sekunden fertig. Senkrecht scrollen geht weiter (touch-action: pan-y).
 * Foto und Karte stehen als echtes HTML darunter, die Leinwand darüber zeigt dasselbe durch das Glas. Ohne WebGL oder mit wenig Bewegung ist die Karte gleich da.
 */
export default function Wisch({ foto, texte, gutschein: k }: { foto: string; texte: [string, string]; gutschein: Gutschein }) {
  const feld = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), bild = useRef<HTMLImageElement>(null), karte = useRef<HTMLDivElement>(null);
  const [stand, setStand] = useState<"" | "zu" | "frei" | "weg">(""), [tipp, setTipp] = useState(false), fertigRuf = useRef<() => void>(() => {});

  useEffect(() => {
    const F = feld.current!, C = cv.current!, B = bild.current!, K = karte.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setStand("weg"); return; }
    let glas: Scheibe | null = null, aus = false, lauf = 0, vorher = 0, w = 0, h = 0, sicht = false, neu = true, hand = false, beginn = 0, ende = 0, letzt: [number, number] | null = null, mitte: [number, number] = [0, 0], gezaehlt = 0;
    const M = document.createElement("canvas"), m = M.getContext("2d")!, P = document.createElement("canvas"), T: Tropfen[] = [], feldT = new Float32Array(TROPFEN * 3), HALB = 0.5;
    // Pinsel: weicher Kreis, einmal gemalt und dann entlang der Bewegung gesetzt
    P.width = P.height = 128; { const x = P.getContext("2d")!, v = x.createRadialGradient(64, 64, 0, 64, 64, 64); v.addColorStop(0, "rgb(0 0 0 / .95)"); v.addColorStop(0.62, "rgb(0 0 0 / .8)"); v.addColorStop(0.84, "rgb(0 0 0 / .2)"); v.addColorStop(1, "rgb(0 0 0 / 0)"); x.fillStyle = v; x.fillRect(0, 0, 128, 128); }
    const setzen = (x: number, y: number, r: number) => { m.drawImage(P, (x - r) * HALB, (y - r) * HALB, r * 2 * HALB, r * 2 * HALB); neu = true; };
    const breite = () => Math.max(46, Math.min(84, w * 0.066)), perle = (x: number, y: number, r = 4 + Math.random() * 5.5) => { if (T.length < TROPFEN) T.push({ x, y, r, v: 0, halt: 0.2 + Math.random() * 0.9, w: Math.random() * 6 }); };
    const ziehen = (x: number, y: number) => {
      const r = breite(), [ax, ay] = letzt ?? [x, y], l = Math.hypot(x - ax, y - ay), n = Math.max(1, Math.ceil(l / (r * 0.16)));
      for (let i = 1; i <= n; i++) setzen(ax + ((x - ax) * i) / n, ay + ((y - ay) * i) / n, r);
      if (l > 3 && Math.random() < l / 190) perle(x + (Math.random() - 0.5) * r, y + r * 0.72);
      letzt = [x, y]; mitte = [x, y];
    };
    /** Das Bild hinter dem Glas: Foto wie im CSS (object-fit: cover) und die Karte, wie sie steht. */
    const dahinter = () => {
      const d = Math.min(2, window.devicePixelRatio || 1, 2560 / w), q = document.createElement("canvas"); q.width = Math.round(w * d); q.height = Math.round(h * d); const x = q.getContext("2d")!; x.scale(d, d);
      const f = Math.max(w / B.naturalWidth, h / B.naturalHeight), [px, py] = getComputedStyle(B).objectPosition.split(" ").map((v) => parseFloat(v) / 100); x.drawImage(B, (w - B.naturalWidth * f) * px, (h - B.naturalHeight * f) * py, B.naturalWidth * f, B.naturalHeight * f);
      const o = F.getBoundingClientRect(), ort = (e: Element) => { const r = e.getBoundingClientRect(); return [r.left - o.left, r.top - o.top, r.width, r.height] as const; }, rund = (e: Element) => { const [a, b, c, z] = ort(e), st = getComputedStyle(e); x.fillStyle = st.backgroundColor; x.beginPath(); x.roundRect(a, b, c, z, Math.min(parseFloat(st.borderTopLeftRadius) || 0, z / 2)); x.fill(); };
      rund(K); K.querySelectorAll("[data-grund]").forEach(rund);
      K.querySelectorAll("svg path").forEach((e) => { const v = (e as SVGPathElement).ownerSVGElement!, [a, b, c] = ort(v), vb = v.viewBox.baseVal; x.save(); x.translate(a, b); x.scale(c / vb.width, c / vb.width); x.translate(-vb.x, -vb.y); x.fillStyle = getComputedStyle(e).color; x.fill(new Path2D(e.getAttribute("d")!)); x.restore(); });
      // Text Wort für Wort dorthin, wo der Browser ihn gesetzt hat
      const texte = document.createTreeWalker(K, NodeFilter.SHOW_TEXT), wort = document.createRange();
      for (let e = texte.nextNode(); e; e = texte.nextNode()) {
        const st = getComputedStyle(e.parentElement!); x.fillStyle = st.color; x.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; x.textBaseline = "alphabetic"; if ("letterSpacing" in x) x.letterSpacing = st.letterSpacing === "normal" ? "0px" : st.letterSpacing;
        for (const z of (e.textContent || "").matchAll(/\S+/g)) { wort.setStart(e, z.index); wort.setEnd(e, z.index + z[0].length); const r = wort.getBoundingClientRect(), mz = x.measureText(z[0]); x.fillText(z[0], r.left - o.left, r.top - o.top + r.height / 2 + (mz.fontBoundingBoxAscent - mz.fontBoundingBoxDescent) / 2); }
      }
      glas!.dahinter(q);
    };
    const messen = () => { w = F.clientWidth; h = F.clientHeight; const d = Math.min(2, window.devicePixelRatio || 1); C.width = Math.round(w * d); C.height = Math.round(h * d); const alt = document.createElement("canvas"); if (M.width > 1) { alt.width = M.width; alt.height = M.height; alt.getContext("2d")!.drawImage(M, 0, 0); } M.width = Math.round(w * HALB); M.height = Math.round(h * HALB); if (alt.width > 1 && alt.height > 1) m.drawImage(alt, 0, 0, M.width, M.height); dahinter(); neu = true; };
    /** Genug frei? Es zählt vor allem die Karte. */
    const pruefen = () => {
      const o = F.getBoundingClientRect(), r = K.getBoundingClientRect(), q = document.createElement("canvas"); q.width = 24; q.height = 14; const x = q.getContext("2d", { willReadFrequently: true })!; let n = 0;
      x.drawImage(M, (r.left - o.left) * HALB, (r.top - o.top) * HALB, r.width * HALB, r.height * HALB, 0, 0, 24, 14); const d = x.getImageData(0, 0, 24, 14).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 150) n++;
      if (n / 336 > 0.62) fertig();
    };
    const fertig = () => { if (ende || !glas) return; ende = performance.now(); setTipp(false); setStand("frei"); if (!lauf) { vorher = ende; lauf = requestAnimationFrame(schritt); } };
    fertigRuf.current = () => { if (glas) fertig(); else { aus = true; setStand("weg"); } };
    /** Die Bahnen, die das Tuch von selbst zieht: erst eine über die Ecke, später alles. */
    const probe = (q: number) => { const a = q * Math.PI * 1.5; ziehen(w * (w < 720 ? 0.18 + 0.64 * q : 0.5 + 0.4 * q), h * (0.3 - 0.13 * Math.sin(a * 1.6))); }, alles = (q: number) => { const a = q * Math.PI * 7; ziehen(w * (0.5 - 0.47 * Math.cos(a)), h * (0.06 + 0.9 * q)); };
    const schritt = (z: number) => {
      const dt = Math.min(0.05, (z - vorher) / 1000); vorher = z; lauf = 0; if (aus || !glas) return; if (!beginn) beginn = z;
      const s1 = (z - beginn) / 1000;
      if (!hand && !ende) { if (s1 > 0.8 && s1 < 2.1) probe(1 - (1 - (s1 - 0.8) / 1.3) ** 3); else if (s1 >= 2.1 && s1 < 7.5) { if (letzt) { letzt = null; setTipp(true); } } else if (s1 >= 7.5) { setTipp(false); const q = (s1 - 7.5) / 3; for (let i = 3; i >= 0; i--) alles(Math.min(1, Math.max(0, q - i * 0.004))); if (q >= 1) fertig(); } }
      if (!ende && z - gezaehlt > 260 && hand) { gezaehlt = z; pruefen(); }
      for (let i = T.length - 1; i >= 0; i--) { const d = T[i]; d.halt -= dt; if (d.halt > 0) continue; d.v = Math.min(d.v + dt * (190 + d.r * 34), 90 + d.r * 34); if (Math.random() < dt * 1.5) { d.halt = 0.1 + Math.random() * 0.5; d.v *= 0.15; } const y = d.y; d.y += d.v * dt; d.x += Math.sin(d.y * 0.045 + d.w) * d.v * dt * 0.16; for (let q = y; q < d.y; q += 3) setzen(d.x, q, d.r * 0.92); d.r = Math.max(2.6, d.r - dt * 0.45); if (d.y > h + 20) T.splice(i, 1); }
      feldT.fill(0); T.forEach((d, i) => feldT.set([d.x, d.y, d.r], i * 3));
      if (neu) { glas.wischen(M); neu = false; }
      const e = ende ? Math.min(1, (z - ende) / 1250) : 0; glas.malen(w, h, feldT, e ? e * e * (3 - 2 * e) : 0, mitte);
      if (e >= 1) { aus = true; setStand("weg"); window.setTimeout(() => { glas?.weg(); glas = null; }, 700); return; }
      if (sicht || ende) lauf = requestAnimationFrame(schritt);
    };
    const wecken = () => { cancelAnimationFrame(lauf); lauf = 0; if (glas && !aus && sicht && !document.hidden) { vorher = performance.now(); lauf = requestAnimationFrame(schritt); } };
    const io = new IntersectionObserver(([e]) => { sicht = e.intersectionRatio > 0.2; wecken(); }, { threshold: [0, 0.2, 0.4] });
    let mass = 0; const ro = new ResizeObserver(() => { if (!glas || aus || (F.clientWidth === w && F.clientHeight === h)) return; clearTimeout(mass); mass = window.setTimeout(() => { if (glas && !aus) messen(); }, 60); });
    const start = () => { if (aus || !F.clientWidth || !B.naturalWidth) return; glas = Scheibe.auf(C); if (!glas) { setStand("weg"); return; } messen(); for (let i = 0; i < 4; i++) perle(w * (0.12 + 0.76 * Math.random()), h * Math.random() * 0.3); glas.wischen(M); glas.malen(w, h, feldT, 0, [0, 0]); setStand("zu"); io.observe(F); ro.observe(F); };
    Promise.all([document.fonts.ready, B.decode().catch(() => undefined)]).then(start);
    const bewegt = (e: PointerEvent) => {
      if (ende || !glas || (e.pointerType === "touch" && !e.buttons)) return; const r = F.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (!hand) { hand = true; letzt = null; setTipp(false); }
      ziehen(x, y);
    };
    const los = () => { letzt = null; if (hand && !ende && glas) pruefen(); }, verloren = (e: Event) => { e.preventDefault(); if (!aus) { aus = true; setStand("weg"); } };
    F.addEventListener("pointerdown", bewegt); F.addEventListener("pointermove", bewegt, { passive: true }); F.addEventListener("pointerup", los); F.addEventListener("pointerleave", los); F.addEventListener("pointercancel", los); document.addEventListener("visibilitychange", wecken); C.addEventListener("webglcontextlost", verloren);
    return () => { aus = true; cancelAnimationFrame(lauf); clearTimeout(mass); io.disconnect(); ro.disconnect(); F.removeEventListener("pointerdown", bewegt); F.removeEventListener("pointermove", bewegt); F.removeEventListener("pointerup", los); F.removeEventListener("pointerleave", los); F.removeEventListener("pointercancel", los); document.removeEventListener("visibilitychange", wecken); C.removeEventListener("webglcontextlost", verloren); glas?.weg(); glas = null; };
  }, []);

  /* eslint-disable @next/next/no-img-element */
  return (
    <div ref={feld} className={`${g.buehne} ${s.wisch}`} data-hoch data-stand={stand || undefined}>
      <img ref={bild} src={foto} alt="" decoding="async" draggable={false} />
      <div ref={karte} className={s.karte} onFocus={() => fertigRuf.current()}>
        <svg className={s.qr} viewBox={`0 0 ${k.qr.n} ${k.qr.n}`} role="img" aria-label={`QR-Code: ${k.gross} ${k.dazu}`}><path d={k.qr.d} fill="currentColor" /></svg>
        <i className={s.mitte} aria-hidden><SFlach /></i>
        <div className={s.satz}><b>{k.gross}</b><span>{k.dazu}</span></div>
        <a href={k.href} rel="nofollow" data-grund><span>{k.taste}</span></a>
        <small>{k.fuer} Code <b>{k.code}</b></small>
      </div>
      <canvas ref={cv} aria-hidden />
      <span className={s.tipp} data-da={tipp || undefined} aria-hidden><i />Wisch die Scheibe frei</span>
      <div className={s.beleg} data-da={stand === "weg" || undefined} aria-hidden><i><Haken /></i><span><b>{texte[0]}</b><small>{texte[1]}</small></span></div>
    </div>
  );
}
