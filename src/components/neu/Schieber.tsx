"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import g from "./seite.module.css";
import s from "./buehnen.module.css";

/** Vergleich zum Schieben (Stefan, 31.12.2026): links Zettel, Tabelle und Chat, rechts dieselbe Woche in Stundello. Der Griff ist ein echter Regler, also auch mit der Tastatur zu bedienen; senkrecht scrollen geht weiter. */
export default function Schieber() {
  const { ref, visible } = useInView<HTMLDivElement>(0.45);
  const [x, setX] = useState(82), los = useRef(false);
  useEffect(() => {
    if (!visible || los.current) return;
    los.current = true;
    if (prefersReducedMotion()) { setX(46); return; }
    let b = 0; const t0 = performance.now(), lauf = (t: number) => { const p = Math.min(1, Math.max(0, (t - t0 - 350) / 1500)); setX(82 - 40 * (1 - Math.pow(1 - p, 3))); if (p < 1) b = requestAnimationFrame(lauf); };
    b = requestAnimationFrame(lauf);
    return () => cancelAnimationFrame(b);
  }, [visible]);
  return (
    <div ref={ref} className={`${g.buehne} ${s.schieber}`} style={{ "--x": `${x}%`, "--bild": "url(/media/gemalt/sand.webp)" } as CSSProperties}>
      <div className={s.bisher} aria-hidden>
        <div className={s.zettel}><b>Stundenzettel KW 1</b>{[["Mo", "6 – 10"], ["Di", "6 – 10 ?"], ["Mi", "krank"], ["Do", "7 – 11"], ["Fr", "fehlt noch"]].map(([a, b]) => <span key={a}><i>{a}</i>{b}</span>)}</div>
        <div className={s.gitter}><b>plan_neu_final_2.xlsx</b><div>{["", "Mo", "Di", "Mi", "Lena", "Stadtpark", "Kita", "Kita", "Marco", "Kita", "", "Praxis", "Petra", "Praxis", "??", "frei"].map((v, i) => <span key={i}>{v}</span>)}</div></div>
        <div className={s.gruppe}><span>Wer kann morgen für Petra?</span><span>Ich nicht, sorry</span><span>Welche Praxis war das nochmal?</span></div>
      </div>
      <div className={s.jetzt} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/media/neu/app/plan.webp?v=4" alt="" width={1600} height={1000} loading="lazy" decoding="async" draggable={false} />
      </div>
      <small className={s.links} aria-hidden>Bisher</small><small className={s.rechts} aria-hidden>Mit Stundello</small>
      <i className={s.griff} aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M9 7.500 4.500 12 9 16.500M15 7.500 19.500 12 15 16.500" /></svg></i>
      <input type="range" min={4} max={96} step={0.5} value={x} onChange={(e) => { los.current = true; setX(Number(e.target.value)); }} aria-label="Vergleich zwischen bisher und mit Stundello" />
    </div>
  );
}
