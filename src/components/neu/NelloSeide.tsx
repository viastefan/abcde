"use client";

import { useEffect, useRef } from "react";
import { Seide } from "@/lib/seide";
import s from "./neu.module.css";

/** Der kleine Nello aus Seide, frei gefaltet wie in Stefans Aufnahme. Rechnet nur, solange er zu sehen ist. */
export default function NelloSeide({ size = 72, ruhe = 0, rede, dauer = 0 }: { size?: number; /** 0 faltet sich frei, 1 bleibt fast rund (für kleine Plätze im Text) */ ruhe?: number; /** wechselt mit jedem neuen Satz: Nello bewegt sich dann `dauer` Millisekunden lang im Takt von Silben */ rede?: number; dauer?: number }) {
  const cv = useRef<HTMLCanvasElement>(null), spricht = useRef<[number, number]>([0, 0]);
  useEffect(() => { if (rede !== undefined && dauer > 0) spricht.current = [performance.now(), performance.now() + dauer]; }, [rede, dauer]);
  useEffect(() => {
    const c = cv.current!;
    const n = Math.round(size * Math.min(window.devicePixelRatio || 1, 2));
    c.width = c.height = n;
    const seide = Seide.auf(c);
    if (!seide) return;
    c.dataset.da = "1";
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let t = 5.2, vorher = 0, bild = 0, sichtbar = true;
    let laut = 0;
    const malen = () => seide.malen({ x: size / 2, y: size / 2, radius: (size / 2 - 1) * (1 - 0.05 * laut), t, ruhe, kraft: 1.25 + 0.5 * laut }, size, size);
    const lauf = (jetzt: number) => {
      bild = requestAnimationFrame(lauf);
      if (!sichtbar || document.hidden) { vorher = jetzt; return; }
      // Sprechen: Silben im Redetempo (gut vier je Sekunde), ungleich betont, weich an- und ausgeblendet.
      const [ab, bis] = spricht.current, drin = jetzt > ab && jetzt < bis ? Math.min(1, (jetzt - ab) / 180, (bis - jetzt) / 260) : 0;
      const silbe = drin * Math.pow(Math.abs(Math.sin(jetzt * 0.0135)), 1.6) * (0.55 + 0.45 * Math.sin(jetzt * 0.0047 + 1.3));
      laut += (silbe - laut) * 0.35;
      t += Math.min((jetzt - vorher) / 1000, 0.05) * (1 + 2.4 * drin); vorher = jetzt;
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
