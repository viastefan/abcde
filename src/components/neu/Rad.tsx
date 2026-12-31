"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import Gesichter from "./Gesichter";
import k from "./schicht.module.css";
import s from "./rad.module.css";

export type Beruf = { k: string; h: string; p: string; /** Beispiel-Einsatz auf der Karte */ ort: string; zeit: string; wer: string[]; schritte: [string, string, string] };
/**
 * Das Berufe-Rad (Stefan, 31.12.2026: „richtig crazy UI rein ballern"): riesige Namen auf einer Walze in 3D, daneben dreht sich im selben Takt die laufende Schicht dieses Berufs herein, so wie sie in der App steht: Uhr, drei Aufgaben, Team. Keine 3D-Icons, echte Teile der App in Bewegung.
 * Dreht von selbst weiter, lässt sich ziehen, antippen und mit den Pfeiltasten bedienen. Das normale Scrollen der Seite bleibt frei.
 */
const GRAD = 22;
export default function Rad({ berufe, name }: { berufe: Beruf[]; name: string }) {
  const { ref, visible } = useInView<HTMLDivElement>(0.3);
  const n = berufe.length, [stand, setStand] = useState(0), [hand, setHand] = useState(false), [zug, setZug] = useState<number | null>(null), [da, setDa] = useState(false);
  const start = useRef<{ y: number; bewegt: boolean } | null>(null), ding = useRef<HTMLDivElement>(null), an = ((Math.round(stand) % n) + n) % n;
  useEffect(() => { if (visible) setDa(true); if (!visible || hand || prefersReducedMotion()) return; const w = setTimeout(() => setStand((v) => v + 1), 2600); return () => clearTimeout(w); }, [visible, hand, stand]);
  const zu = useCallback((i: number) => { setHand(true); setStand((v) => { const jetzt = Math.round(v), d = ((((i - jetzt) % n) + n + n / 2) % n) - n / 2; return jetzt + Math.round(d); }); }, [n]);
  const ab = (e: PointerEvent) => { start.current = { y: e.clientY, bewegt: false }; };
  const ziehen = (e: PointerEvent<HTMLElement>) => { const v = start.current; if (!v || (e.pointerType === "mouse" && !e.buttons)) return; const d = e.clientY - v.y; if (!v.bewegt && Math.abs(d) < 6) return; if (!v.bewegt) { v.bewegt = true; setHand(true); e.currentTarget.setPointerCapture(e.pointerId); } setZug(d / 92); };
  const los = () => { if (start.current?.bewegt && zug !== null) setStand((v) => Math.round(v - zug)); setZug(null); setTimeout(() => { start.current = null; }, 0); };
  const kippen = (e: PointerEvent<HTMLElement>) => { if (e.pointerType !== "mouse" || !ding.current) return; const r = e.currentTarget.getBoundingClientRect(); ding.current.style.setProperty("--kx", `${((e.clientX - r.left) / r.width - 0.5) * 26}deg`); ding.current.style.setProperty("--ky", `${((e.clientY - r.top) / r.height - 0.5) * -20}deg`); };
  const lage = stand - (zug ?? 0);
  return (
    <div ref={ref} className={s.rad} role="group" aria-label={name} onPointerMove={kippen}>
      <div className={s.karten} ref={ding} aria-hidden>
        {berufe.map((b, i) => (da || !i ? <div key={b.k} data-an={i === an || undefined} data-weg={i === (an - 1 + n) % n || undefined}>
          <header><span><b>{b.ort}</b><small>{b.zeit}</small></span><Gesichter wer={b.wer} size={38} /></header>
          <div className={s.lauf}><span className={k.pegel}><i /><i /><i /><i /></span><b className={k.uhr}>01:36:<u /></b><em>Beenden</em></div>
          {b.schritte.map((x, y) => <p key={x} style={{ "--i": y } as CSSProperties}><i><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M2.8 6.3l2.2 2.2 4.3-4.7" /></svg></i>{x}</p>)}
        </div> : null))}
      </div>
      <div className={s.walze} data-zug={zug !== null || undefined} onPointerDown={ab} onPointerMove={ziehen} onPointerUp={los} onPointerCancel={los} onFocus={() => setHand(true)} onKeyDown={(e) => { const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; if (d) { e.preventDefault(); zu(an + d); (e.currentTarget.children[(an + d + n) % n] as HTMLElement).focus({ preventScroll: true }); /* der alte Knopf dreht sich weg und wird unsichtbar, der Fokus geht mit */ } }}>
        {berufe.map((b, i) => { const d = ((((i - lage) % n) + n + n / 2) % n) - n / 2; return <button key={b.k} type="button" aria-pressed={i === an} tabIndex={i === an ? 0 : -1} onClick={() => { if (!start.current?.bewegt) zu(i); }} style={{ "--g": `${-d * GRAD}deg`, "--o": Math.max(0, 1 - Math.abs(d) * 0.27), visibility: Math.abs(d) > 3.7 ? "hidden" : undefined } as CSSProperties}>{b.h}</button>; })}
      </div>
      <div className={s.satz}>{berufe.map((b, i) => <p key={b.k} data-an={i === an || undefined}><span className="sr-only">{b.h}: </span>{b.p}</p>)}</div>
    </div>
  );
}
