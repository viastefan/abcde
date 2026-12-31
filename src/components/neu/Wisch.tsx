"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { SFlach } from "@/components/Logo";
import { Papier } from "@/lib/papier";
import { Scheibe, TROPFEN } from "@/lib/scheibe";
import type { SignQr } from "@/lib/signs-qr";
import { Haken } from "./Szenen";
import g from "./seite.module.css";
import s from "./wisch.module.css";

export type Gutschein = { gross: string; dazu: string; fuer: string; taste: string; code: string; href: string; qr: SignQr };
type Tropfen = { x: number; y: number; r: number; v: number; halt: number; w: number };

/** Eine Ziffer, die beim Aufdecken einmal durchläuft und wieder auf sich selbst stehen bleibt. */
const Ziffer = ({ z, i }: { z: number; i: number }) => <i className={s.ziffer} style={{ "--i": i, "--n": 10 + i * 10 } as CSSProperties}>{z}<u data-rolle aria-hidden>{Array.from({ length: 11 + i * 10 }, (_, n) => <em key={n}>{(z + n) % 10}</em>)}</u></i>;

/**
 * Reinigung (Stefan, 31.12.2026): Die Scheibe ist beschlagen. Wer sie mit Maus oder Finger freiwischt, findet den Gutschein mit QR-Code dahinter; er ist echt (lib/tarif.ts, START_GUTSCHEIN).
 * Der Gutschein liegt auf farbigen Papierbahnen, die live übereinanderziehen (lib/papier.ts). Beim Aufdecken schießt eine Welle Farbe hindurch, die Zahl läuft einmal durch, die Karte hebt sich.
 * Wischen am Handy (Stefan, 31.12.2026: „klappt nicht, geht nur tippen"): Safari brach die Zeiger-Ereignisse ab, sobald sich die Seite bewegen konnte. Darum eigene Berührungs-Ereignisse: Wer quer oder schräg beginnt, wischt frei in alle Richtungen und die Seite hält still; wer klar senkrecht streicht, scrollt wie immer, und auch das zieht eine Bahn. Beim Scrollen wird nie etwas aufgehalten.
 * Zuerst zieht das Tuch von selbst eine Bahn über den Gutschein und wartet dann. Wischt niemand (weiter), macht es nach ein paar Sekunden fertig.
 * Foto und Karte stehen als echtes HTML darunter, das Glas darüber ist durchsichtig, wo gewischt wurde. Ohne WebGL oder mit wenig Bewegung ist die Karte gleich da.
 */
export default function Wisch({ foto, texte, gutschein: k }: { foto: string; texte: [string, string]; gutschein: Gutschein }) {
  const feld = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), bild = useRef<HTMLImageElement>(null), karte = useRef<HTMLDivElement>(null), grund = useRef<HTMLCanvasElement>(null);
  const [stand, setStand] = useState<"" | "zu" | "frei" | "weg">(""), [tipp, setTipp] = useState(false), fertigRuf = useRef<() => void>(() => {}), wo = useRef<[number, number, number]>([0, 0, 0]);

  useEffect(() => {
    const F = feld.current!, C = cv.current!, B = bild.current!, K = karte.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setStand("weg"); return; }
    let fertigAb = () => {}; let glas: Scheibe | null = null, aus = false, lauf = 0, vorher = 0, w = 0, h = 0, sicht = false, neu = true, hand = false, beginn = 0, ende = 0, letzt: [number, number] | null = null, mitte: [number, number] = [0, 0], gezaehlt = 0, zuletzt = 0;
    const M = document.createElement("canvas"), m = M.getContext("2d")!, P = document.createElement("canvas"), T: Tropfen[] = [], feldT = new Float32Array(TROPFEN * 3), HALB = 0.5;
    // Pinsel: weicher Kreis, einmal gemalt und dann entlang der Bewegung gesetzt
    P.width = P.height = 128; { const x = P.getContext("2d")!, v = x.createRadialGradient(64, 64, 0, 64, 64, 64); v.addColorStop(0, "rgb(0 0 0 / .95)"); v.addColorStop(0.62, "rgb(0 0 0 / .8)"); v.addColorStop(0.84, "rgb(0 0 0 / .2)"); v.addColorStop(1, "rgb(0 0 0 / 0)"); x.fillStyle = v; x.fillRect(0, 0, 128, 128); }
    const setzen = (x: number, y: number, r: number) => { m.drawImage(P, (x - r) * HALB, (y - r) * HALB, r * 2 * HALB, r * 2 * HALB); neu = true; };
    const breite = () => (w < 720 ? 56 : Math.max(46, Math.min(84, w * 0.066))), perle = (x: number, y: number, r = 4 + Math.random() * 5.5) => { if (T.length < TROPFEN) T.push({ x, y, r, v: 0, halt: 0.2 + Math.random() * 0.9, w: Math.random() * 6 }); };
    const ziehen = (x: number, y: number) => {
      const r = breite(), [ax, ay] = letzt ?? [x, y], l = Math.hypot(x - ax, y - ay), n = Math.max(1, Math.ceil(l / (r * 0.16)));
      for (let i = 1; i <= n; i++) setzen(ax + ((x - ax) * i) / n, ay + ((y - ay) * i) / n, r);
      if (l > 3 && Math.random() < l / 190) perle(x + (Math.random() - 0.5) * r, y + r * 0.72);
      letzt = [x, y]; mitte = [x, y]; const k = K.getBoundingClientRect(), f = F.getBoundingClientRect(); wo.current = [x - (k.left - f.left), y - (k.top - f.top), 1];
    };
    /** Das Bild hinter dem Glas: Foto wie im CSS (object-fit: cover) und die Karte, wie sie steht. */
    const dahinter = () => {
      const d = Math.min(2, window.devicePixelRatio || 1, 2560 / w), q = document.createElement("canvas"); q.width = Math.round(w * d); q.height = Math.round(h * d); const x = q.getContext("2d")!; x.scale(d, d);
      x.fillStyle = getComputedStyle(F).backgroundColor; x.fillRect(0, 0, w, h);
      const bw = B.clientWidth, bh = B.clientHeight, f = Math.max(bw / B.naturalWidth, bh / B.naturalHeight), [px, py] = getComputedStyle(B).objectPosition.split(" ").map((v) => parseFloat(v) / 100); x.save(); x.beginPath(); x.rect(0, 0, bw, bh); x.clip(); x.drawImage(B, (bw - B.naturalWidth * f) * px, (bh - B.naturalHeight * f) * py, B.naturalWidth * f, B.naturalHeight * f); x.restore();
      const o = F.getBoundingClientRect(), ort = (e: Element) => { const r = e.getBoundingClientRect(); return [r.left - o.left, r.top - o.top, r.width, r.height] as const; }, rund = (e: Element) => { const [a, b, c, z] = ort(e), st = getComputedStyle(e); x.fillStyle = st.backgroundColor; x.beginPath(); x.roundRect(a, b, c, z, Math.min(parseFloat(st.borderTopLeftRadius) || 0, z / 2)); x.fill(); };
      const G = grund.current!, [ka, kb, kc, kd] = ort(K); x.save(); x.beginPath(); x.roundRect(ka, kb, kc, kd, parseFloat(getComputedStyle(K).borderTopLeftRadius) || 0); x.clip(); x.fillStyle = "#1f62f0"; x.fillRect(ka, kb, kc, kd); if (G.width > 1) x.drawImage(G, ka, kb, kc, kd); x.restore();
      K.querySelectorAll("[data-grund]").forEach(rund);
      K.querySelectorAll("svg path").forEach((e) => { const v = (e as SVGPathElement).ownerSVGElement!, [a, b, c] = ort(v), vb = v.viewBox.baseVal; x.save(); x.translate(a, b); x.scale(c / vb.width, c / vb.width); x.translate(-vb.x, -vb.y); x.fillStyle = getComputedStyle(e).color; x.fill(new Path2D(e.getAttribute("d")!)); x.restore(); });
      // Text Wort für Wort dorthin, wo der Browser ihn gesetzt hat
      const texte = document.createTreeWalker(K, NodeFilter.SHOW_TEXT), wort = document.createRange();
      for (let e = texte.nextNode(); e; e = texte.nextNode()) {
        if (e.parentElement!.closest("[data-rolle]")) continue;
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
      if (n / 336 > (w < 720 ? 0.58 : 0.6)) fertig();
    };
    const fertig = () => { if (ende || !glas) return; ende = performance.now(); fertigAb(); setTipp(false); setStand("frei"); if (!lauf) { vorher = ende; lauf = requestAnimationFrame(schritt); } };
    fertigRuf.current = () => { if (glas) fertig(); else { aus = true; setStand("weg"); } };
    /** Die Bahnen, die das Tuch von selbst zieht: erst eine über die Ecke, später alles. */
    const probe = (q: number) => { const a = q * Math.PI * 1.5; const r = K.getBoundingClientRect(), o = F.getBoundingClientRect(); ziehen(r.left - o.left + r.width * (0.1 + 0.8 * q), r.top - o.top + r.height * (0.24 - 0.13 * Math.sin(a * 1.6))); }, alles = (q: number) => { const a = q * Math.PI * 7; ziehen(w * (0.5 - 0.47 * Math.cos(a)), h * (0.06 + 0.9 * q)); };
    const schritt = (z: number) => {
      const dt = Math.min(0.05, (z - vorher) / 1000); vorher = z; lauf = 0; if (aus || !glas) return; if (!beginn) beginn = z;
      const s1 = (z - beginn) / 1000;
      if (!hand && !ende) { if (s1 > 0.8 && s1 < 2.1) probe(1 - (1 - (s1 - 0.8) / 1.3) ** 3); else if (s1 >= 2.1 && s1 < 7.5) { if (letzt) { letzt = null; setTipp(true); } } else if (s1 >= 7.5) { setTipp(false); const q = (s1 - 7.5) / 3; for (let i = 3; i >= 0; i--) alles(Math.min(1, Math.max(0, q - i * 0.004))); if (q >= 1) fertig(); } }
      if (hand && !ende && z - zuletzt > 5000) { hand = false; beginn = z - 7500; } // aufgehört: das Tuch macht fertig
      if (!ende && z - gezaehlt > 260 && hand) { gezaehlt = z; pruefen(); }
      for (let i = T.length - 1; i >= 0; i--) { const d = T[i]; d.halt -= dt; if (d.halt > 0) continue; d.v = Math.min(d.v + dt * (190 + d.r * 34), 90 + d.r * 34); if (Math.random() < dt * 1.5) { d.halt = 0.1 + Math.random() * 0.5; d.v *= 0.15; } const y = d.y; d.y += d.v * dt; d.x += Math.sin(d.y * 0.045 + d.w) * d.v * dt * 0.16; for (let q = y; q < d.y; q += 3) setzen(d.x, q, d.r * 0.92); d.r = Math.max(2.6, d.r - dt * 0.45); if (d.y > h + 20) T.splice(i, 1); }
      feldT.fill(0); T.forEach((d, i) => feldT.set([d.x, d.y, d.r], i * 3));
      if (neu) { glas.wischen(M); neu = false; }
      const e = ende ? Math.min(1, (z - ende) / 1250) : 0; glas.malen(w, h, feldT, e ? e * e * (3 - 2 * e) : 0, mitte);
      if (e >= 1) { aus = true; setStand("weg"); window.setTimeout(() => { glas?.weg(); glas = null; }, 60); return; }
      if (sicht || ende) lauf = requestAnimationFrame(schritt);
    };
    const wecken = () => { cancelAnimationFrame(lauf); lauf = 0; if (glas && !aus && sicht && !document.hidden) { vorher = performance.now(); lauf = requestAnimationFrame(schritt); } };
    const io = new IntersectionObserver(([e]) => { sicht = e.intersectionRatio > 0.2; wecken(); }, { threshold: [0, 0.2, 0.4] });
    let mass = 0; const ro = new ResizeObserver(() => { if (!glas || aus || (F.clientWidth === w && F.clientHeight === h)) return; clearTimeout(mass); mass = window.setTimeout(() => { if (glas && !aus) messen(); }, 60); });
    const start = () => { if (aus || !F.clientWidth || !B.naturalWidth) return; glas = Scheibe.auf(C); if (!glas) { setStand("weg"); return; } messen(); for (let i = 0; i < 4; i++) perle(w * (0.12 + 0.76 * Math.random()), h * Math.random() * 0.3); glas.wischen(M); glas.malen(w, h, feldT, 0, [0, 0]); setStand("zu"); io.observe(F); ro.observe(F); };
    Promise.all([document.fonts.ready, B.decode().catch(() => undefined)]).then(start);
    const wischt = (x: number, y: number) => { zuletzt = performance.now(); if (!hand) { hand = true; letzt = null; setTipp(false); } ziehen(x, y); wecken1(); }, wecken1 = () => { if (!lauf && glas && !aus) { vorher = performance.now(); lauf = requestAnimationFrame(schritt); } };
    const los = () => { letzt = null; if (hand && !ende && glas) pruefen(); }, verloren = (e: Event) => { e.preventDefault(); if (!aus) { aus = true; setStand("weg"); } };
    // Maus und Stift
    const bewegt = (e: PointerEvent) => { if (e.pointerType === "touch" || ende || !glas) return; const r = F.getBoundingClientRect(); wischt(e.clientX - r.left, e.clientY - r.top); }, raus = (e: PointerEvent) => { if (e.pointerType !== "touch") los(); };
    // Finger: Die ersten Bildpunkte entscheiden, ob gewischt oder gescrollt wird. Kurz nach einem Wisch gilt auch senkrecht als Wischen, so geht es hin und her.
    let art: "" | "wisch" | "roll" = "", sx = 0, sy = 0, rand0 = { left: 0, top: 0 };
    const an = (e: TouchEvent) => { if (ende || !glas || e.touches.length > 1) { art = "roll"; return; } const f = e.touches[0]; rand0 = F.getBoundingClientRect(); sx = f.clientX; sy = f.clientY; art = ""; letzt = null; const eben = hand && performance.now() - zuletzt < 900; if (eben) art = "wisch"; };
    const zieht = (e: TouchEvent) => {
      if (ende || !glas || e.touches.length > 1) return; const f = e.touches[0], dx = f.clientX - sx, dy = f.clientY - sy;
      if (!art) { if (Math.hypot(dx, dy) < 4) return; art = Math.abs(dy) > Math.abs(dx) * 1.5 ? "roll" : "wisch"; ziehen(sx - rand0.left, sy - rand0.top); }
      if (art === "wisch" && e.cancelable) e.preventDefault();
      wischt(f.clientX - rand0.left, f.clientY - rand0.top); // beim Scrollen bleibt der Bezug der Anfang: So zieht auch das eine Bahn
    };
    const hoch = (e: TouchEvent) => { if (!art && !ende && glas && e.changedTouches[0]) wischt(sx - rand0.left, sy - rand0.top); los(); art = ""; };
    const ab = () => { F.removeEventListener("touchmove", zieht); }; // nach dem Aufdecken hört hier nichts mehr mit
    fertigAb = ab;
    F.addEventListener("pointerdown", bewegt); F.addEventListener("pointermove", bewegt, { passive: true }); F.addEventListener("pointerleave", raus); F.addEventListener("touchstart", an, { passive: true }); F.addEventListener("touchmove", zieht, { passive: false }); F.addEventListener("touchend", hoch); F.addEventListener("touchcancel", hoch); document.addEventListener("visibilitychange", wecken); C.addEventListener("webglcontextlost", verloren);
    return () => { aus = true; cancelAnimationFrame(lauf); clearTimeout(mass); io.disconnect(); ro.disconnect(); ab(); F.removeEventListener("pointerdown", bewegt); F.removeEventListener("pointermove", bewegt); F.removeEventListener("pointerleave", raus); F.removeEventListener("touchstart", an); F.removeEventListener("touchend", hoch); F.removeEventListener("touchcancel", hoch); document.removeEventListener("visibilitychange", wecken); C.removeEventListener("webglcontextlost", verloren); glas?.weg(); glas = null; };
  }, []);

  // Die Papierbahnen: ruhig, solange das Glas davor ist; beim Aufdecken einmal schnell, dann wieder ruhig.
  const los = useRef(0);
  useEffect(() => { if ((stand === "frei" || stand === "weg") && !los.current) los.current = performance.now(); }, [stand]);
  useEffect(() => {
    const G = grund.current!, K = karte.current!, p = Papier.auf(G), ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches; if (!p) return;
    let lauf = 0, vorher = 0, zeit = 4, fluss = 0, kraft = 0, x = 0, y = 0, da = true, letztes = 0, d = 1, frei = 1, schrift: [number, number, number, number] = [0, 0, 0, 0];
    const bild = (farbe: number) => p.malen(zeit, fluss, farbe, d, [x, y, kraft], schrift, frei);
    const messen = () => { d = Math.min(2, window.devicePixelRatio || 1); const b = G.clientWidth, h = G.clientHeight; if (!b || !h) return; G.width = Math.round(b * d); G.height = Math.round(h * d); const k = G.getBoundingClientRect(), t = K.querySelector("[data-schrift]")!.getBoundingClientRect(); schrift = [(t.left - k.left) / k.width, (t.top - k.top) / k.height, (t.right - k.left) / k.width, (t.bottom - k.top) / k.height]; const a = K.querySelector("[data-grund]")!.getBoundingClientRect(); frei = a.top - k.top < 20 ? (a.left - k.left) / k.width : 1; bild(0); };
    const schritt = (z: number) => {
      lauf = requestAnimationFrame(schritt); const seit = los.current ? (z - los.current) / 1000 : -1, wach = seit >= 0 && seit < 2.6; if (!wach && z - letztes < 30) return; // sonst reichen 30 Bilder je Sekunde
      const dt = Math.min(0.06, (z - vorher) / 1000); vorher = letztes = z; zeit += dt; const eile = seit < 0 ? 0 : Math.exp(-seit * 1.9) * Math.min(1, seit * 5); fluss += dt * (0.16 + 5.2 * eile);
      const [wx, wy, wk] = wo.current; x += (wx - x) * (1 - Math.exp(-dt * 9)); y += (wy - y) * (1 - Math.exp(-dt * 9)); kraft += (wk - kraft) * (1 - Math.exp(-dt * 4)); if (wk) wo.current = [wx, wy, Math.max(0, wk - dt * 0.9)];
      bild(seit >= 0 && seit < 2.4 ? 0.62 * Math.sin((Math.PI * seit) / 2.4) ** 2 : 0);
    };
    messen(); const ro = new ResizeObserver(messen); ro.observe(G); document.fonts.ready.then(messen);
    const io = new IntersectionObserver(([e]) => { da = e.isIntersecting; cancelAnimationFrame(lauf); if (da && !ruhig) { vorher = performance.now(); lauf = requestAnimationFrame(schritt); } }); io.observe(G);
    const fuehlt = (e: PointerEvent) => { const k = G.getBoundingClientRect(); wo.current = [e.clientX - k.left, e.clientY - k.top, 1]; }; K.addEventListener("pointermove", fuehlt, { passive: true }); K.addEventListener("pointerdown", fuehlt, { passive: true });
    return () => { cancelAnimationFrame(lauf); ro.disconnect(); io.disconnect(); K.removeEventListener("pointermove", fuehlt); K.removeEventListener("pointerdown", fuehlt); p.weg(); };
  }, []);

  /* eslint-disable @next/next/no-img-element */
  return (
    <div ref={feld} className={`${g.buehne} ${s.wisch}`} data-hoch data-stand={stand || undefined}>
      <img ref={bild} src={foto} alt="" decoding="async" draggable={false} />
      <div ref={karte} className={s.karte} onFocus={() => fertigRuf.current()}>
        <canvas ref={grund} className={s.papier} aria-hidden />
        <div className={s.satz} data-schrift><b>{[...k.gross].map((c, i) => (/\d/.test(c) ? <Ziffer key={i} z={Number(c)} i={i} /> : c))}</b><span>{k.dazu}</span></div>
        <div className={s.abschnitt} data-grund>
          <div className={s.code}><svg viewBox={`0 0 ${k.qr.n} ${k.qr.n}`} role="img" aria-label={`QR-Code: ${k.gross} ${k.dazu}`}><path d={k.qr.d} fill="currentColor" /></svg><i aria-hidden><SFlach /></i></div>
          <p><span>Code</span><b>{k.code}</b><small>{k.fuer}</small></p>
          <a href={k.href} rel="nofollow" data-grund><span>{k.taste}</span></a>
        </div>
      </div>
      <canvas ref={cv} aria-hidden />
      <span className={s.tipp} data-da={tipp || undefined} aria-hidden><i />Wisch die Scheibe frei</span>
      <div className={s.beleg} data-da={stand === "weg" || undefined} aria-hidden><i><Haken /></i><span><b>{texte[0]}</b><small>{texte[1]}</small></span></div>
    </div>
  );
}
