"use client";

import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import { Haken } from "./Szenen";
import g from "./seite.module.css";
import s from "./buehnen.module.css";

/**
 * Reinigung (Stefan, 31.12.2026): die Scheibe ist beschlagen, man wischt sie mit Maus oder Finger klar. Ohne Zutun zieht das Tuch einmal selbst darüber. Senkrecht scrollen geht weiter (touch-action: pan-y).
 * Der Beschlag ist dasselbe Foto, winzig verkleinert und wieder groß gezogen, darüber Weiß. Ist genug frei, kommt der Eintrag aus dem Rundgang.
 */
export default function Wisch({ foto, texte }: { foto: string; texte: [string, string] }) {
  const { ref, visible } = useInView<HTMLDivElement>(0.35);
  const cv = useRef<HTMLCanvasElement>(null), bild = useRef<HTMLImageElement>(null), hand = useRef(false), [fertig, setFertig] = useState(false);
  const letzt = useRef<[number, number] | null>(null), start = useRef(false);
  const beschlag = () => {
    const c = cv.current, b = bild.current; if (!c || !b?.naturalWidth) return;
    if (!c.clientWidth || !c.clientHeight || !b.naturalWidth) return;
    const w = c.width = c.clientWidth, h = c.height = c.clientHeight, x = c.getContext("2d")!, f = Math.max(w / b.naturalWidth, h / b.naturalHeight), px = parseFloat(getComputedStyle(b).objectPosition) / 100 || 0.5, k = document.createElement("canvas");
    k.width = 26; k.height = Math.max(1, Math.round((26 * h) / w));
    k.getContext("2d")!.drawImage(b, (b.naturalWidth - w / f) * px, (b.naturalHeight - h / f) / 2, w / f, h / f, 0, 0, k.width, k.height);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(k, -8, -8, w + 16, h + 16);
    x.fillStyle = "rgb(236 243 250 / .62)"; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = "destination-out"; x.lineCap = "round"; x.lineJoin = "round";
  };
  const zieh = (px: number, py: number) => {
    const c = cv.current, x = c?.getContext("2d"); if (!c || !x) return;
    const r = Math.max(74, c.width * 0.12), [ax, ay] = letzt.current ?? [px, py];
    for (const [br, a] of [[r, 0.18], [r * 0.82, 0.4], [r * 0.62, 1]]) { x.strokeStyle = `rgb(0 0 0 / ${a})`; x.lineWidth = br; x.beginPath(); x.moveTo(ax, ay); x.lineTo(px + 0.01, py); x.stroke(); }
    letzt.current = [px, py];
  };
  const pruefe = () => { const c = cv.current, k = document.createElement("canvas"); if (!c?.width) return; k.width = 30; k.height = 18; const x = k.getContext("2d")!; x.drawImage(c, 0, 0, 30, 18); const d = x.getImageData(0, 0, 30, 18).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 90) n++; if (n / 540 > 0.45) setFertig(true); };
  useEffect(() => {
    const b = bild.current; if (!b) return;
    if (b.complete) beschlag(); else b.onload = beschlag;
    let breit = cv.current?.clientWidth ?? 0; const ro = new ResizeObserver(() => { const w = cv.current?.clientWidth ?? 0; if (Math.abs(w - breit) > 2) { breit = w; beschlag(); } }); if (cv.current) ro.observe(cv.current);
    return () => ro.disconnect();
  }, []);
  // Vorführen: das Tuch zieht in Bahnen über die Scheibe, bis jemand selbst wischt.
  useEffect(() => {
    if (!visible || start.current) return;
    start.current = true;
    if (prefersReducedMotion()) { const c = cv.current; c?.getContext("2d")?.clearRect(0, 0, c.width, c.height); setFertig(true); return; }
    let lauf = 0; const t0 = performance.now() + 650, D = 3400;
    const bild = (t: number) => {
      if (hand.current) return;
      const p = (t - t0) / D, c = cv.current;
      if (p >= 0 && c?.width) { const q = Math.min(1, p), a = q * Math.PI * 2 * 2.5; for (let i = 3; i >= 0; i--) { const z = Math.max(0, a - i * 0.045); zieh(c.width * (0.5 - 0.4 * Math.cos(z)), c.height * (0.1 + 0.82 * (z / (Math.PI * 5)))); } if (Math.random() < 0.1 || p >= 1) pruefe(); }
      if (p < 1) lauf = requestAnimationFrame(bild); else letzt.current = null;
    };
    lauf = requestAnimationFrame(bild);
    return () => cancelAnimationFrame(lauf);
  }, [visible]);
  const ort = (e: React.PointerEvent) => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  /* eslint-disable @next/next/no-img-element */
  return (
    <div ref={ref} className={`${g.buehne} ${s.wisch}`} data-hoch style={{ "--bild": "none" } as React.CSSProperties} aria-hidden
      onPointerMove={(e) => { if (e.pointerType === "touch" && !e.buttons) return; if (!hand.current) { hand.current = true; letzt.current = null; } zieh(...ort(e)); if (Math.random() < 0.12) pruefe(); }}
      onPointerLeave={() => { letzt.current = null; }} onPointerUp={() => { letzt.current = null; pruefe(); }}>
      <img ref={bild} src={foto} alt="" decoding="async" draggable={false} />
      <canvas ref={cv} />
      <div className={s.beleg} data-da={fertig || undefined}><i><Haken /></i><span><b>{texte[0]}</b><small>{texte[1]}</small></span></div>
    </div>
  );
}
