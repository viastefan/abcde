"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import s from "./duell.module.css";

export type Runde = { h: string; alt: string; neu: string; szene: ReactNode };
/** Vergleich Punkt für Punkt (Stefan, 31.12.2026): links die Themen groß, rechts oben der alte Weg auf einem grauen Zettel, darunter derselbe Punkt in Stundello: Text oben links, die Szene steht darunter. Am Handy steht jeder Punkt für sich. */
export default function Duell({ runden, alt, neu }: { runden: Runde[]; alt: string; neu: string }) {
  const { ref, visible } = useInView<HTMLDivElement>(0.35);
  const [an, setAn] = useState(0), [hand, setHand] = useState(false);
  useEffect(() => { if (!visible || hand || prefersReducedMotion()) return; const w = setTimeout(() => setAn((a) => (a + 1) % runden.length), 6000); return () => clearTimeout(w); }, [visible, hand, an, runden.length]);
  return (
    <div ref={ref} className={s.duell}>
      <div className={s.themen}>{runden.map((r, i) => <button key={r.h} type="button" aria-pressed={i === an} onClick={() => { setHand(true); setAn(i); }}>{r.h}</button>)}</div>
      <div className={s.ring}>
        {runden.map((r, i) => (
          <article key={r.h} data-an={i === an || undefined} style={{ "--i": i } as CSSProperties}>
            <h3>{r.h}</h3>
            <div className={s.alt}><b>{alt}</b><p>{r.alt}</p></div>
            <div className={s.neu}><div aria-hidden>{r.szene}</div><p><b>{neu}</b>{r.neu}</p></div>
          </article>
        ))}
      </div>
    </div>
  );
}
