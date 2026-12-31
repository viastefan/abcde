"use client";

import { useEffect, useState } from "react";
import DachMap from "@/components/DachMap";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import s from "./heimat.module.css";

/** Lage der Nadel auf der Karte (Prozent der Zeichenfläche): Bayern oder Frankfurt. */
const ORT = { bayern: [57, 67], frankfurt: [26, 53.5] } as const;
/** Kopfbühne von /unternehmen (Stefan, 31.12.2026): je eine Angabe riesig, daneben die Punktkarte; die Nadel springt an den Ort. Antippen geht auch. */
export default function Heimat({ worte }: { worte: [wort: string, dazu: string, ort: keyof typeof ORT][] }) {
  const { ref, visible } = useInView<HTMLDivElement>(0.3);
  const [an, setAn] = useState(0), [hand, setHand] = useState(false), [x, y] = ORT[worte[an][2]];
  useEffect(() => { if (!visible || hand || prefersReducedMotion()) return; const w = setTimeout(() => setAn((a) => (a + 1) % worte.length), 3600); return () => clearTimeout(w); }, [visible, hand, an, worte.length]);
  return (
    <div ref={ref} className={s.heimat}>
      <div className={s.karte} aria-hidden><div className="site-scope"><DachMap /></div><i style={{ left: `${x}%`, top: `${y}%` }}><u key={an} /></i></div>
      <div className={s.worte}>{worte.map(([w, d], i) => <p key={w} data-an={i === an || undefined}><b>{w}</b><span>{d}</span></p>)}</div>
      <div className={s.punkte}>{worte.map(([w], i) => <button key={w} type="button" aria-label={w} aria-pressed={i === an} onClick={() => { setHand(true); setAn(i); }}><i key={`${an}${visible}`} data-lauf={(i === an && visible && !hand) || undefined} /></button>)}</div>
    </div>
  );
}
