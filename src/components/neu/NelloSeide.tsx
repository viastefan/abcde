"use client";

import { useEffect, useRef } from "react";
import { Seide } from "@/lib/seide";
import s from "./neu.module.css";

/** Der kleine Nello aus Seide, frei gefaltet wie in Stefans Aufnahme. Rechnet nur, solange er zu sehen ist. */
export default function NelloSeide({ size = 72, ruhe = 0 }: { size?: number; /** 0 faltet sich frei, 1 bleibt fast rund (für kleine Plätze im Text) */ ruhe?: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current!;
    const n = Math.round(size * Math.min(window.devicePixelRatio || 1, 2));
    c.width = c.height = n;
    const seide = Seide.auf(c);
    if (!seide) return;
    c.dataset.da = "1";
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let t = 5.2, vorher = 0, bild = 0, sichtbar = true;
    const malen = () => seide.malen({ x: size / 2, y: size / 2, radius: size / 2 - 1, t, ruhe, kraft: 1.25 }, size, size);
    const lauf = (jetzt: number) => {
      bild = requestAnimationFrame(lauf);
      if (!sichtbar || document.hidden) { vorher = jetzt; return; }
      t += Math.min((jetzt - vorher) / 1000, 0.05); vorher = jetzt;
      malen();
    };
    malen();
    const blick = new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; });
    blick.observe(c);
    if (!ruhig) bild = requestAnimationFrame(lauf);
    return () => { cancelAnimationFrame(bild); blick.disconnect(); seide.weg(); };
  }, [size, ruhe]);
  return <canvas ref={cv} className={s.nello} style={{ width: size, height: size }} aria-hidden />;
}
