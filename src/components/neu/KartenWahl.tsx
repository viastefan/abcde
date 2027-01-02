"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { nahe } from "@/lib/nahe";
import s from "./motion.module.css";

/**
 * Die drei Karten „Vom Plan bis zum Lohn": am Rechner nebeneinander, am Handy ein Slider wie bei Apple (Stefan, 02.01.2027: „einfach nur mit Slider, unten Pfeil wie bei Apple, aber automatisch wischen nach 5 Sekunden").
 * Der Punkt der gezeigten Karte ist lang und füllt sich in 5 Sekunden (motion.module.css, .lauf), dann geht es weiter, nach der letzten von vorn. Ein Finger auf den Karten hält an, außerhalb des Bildes steht er.
 * Bei reduzierter Bewegung läuft nichts von selbst; Wischen, Punkte und Pfeile gehen weiter.
 */
export default function KartenWahl({ namen, vor, zurueck, children }: { namen: string[]; vor: string; zurueck: string; children: ReactNode }) {
  const reihe = useRef<HTMLDivElement>(null), [n, setN] = useState(0), [an, setAn] = useState(false), [hand, setHand] = useState(false);
  const schritt = () => { const el = reihe.current, a = el?.children[0] as HTMLElement | undefined, b = el?.children[1] as HTMLElement | undefined; return a && b ? b.offsetLeft - a.offsetLeft : 0; };
  const zu = (i: number) => reihe.current?.scrollTo({ left: ((i + namen.length) % namen.length) * schritt(), behavior: "smooth" });
  useEffect(() => {
    const el = reihe.current; if (!el) return;
    const lies = () => { const w = schritt(); if (w > 0) setN(Math.max(0, Math.min(namen.length - 1, Math.round(el.scrollLeft / w)))); };
    const halt = () => setHand(true), los = () => setHand(false), weg = nahe(el, setAn, "-20% 0px");
    el.addEventListener("scroll", lies, { passive: true }); el.addEventListener("touchstart", halt, { passive: true }); el.addEventListener("touchend", los); el.addEventListener("touchcancel", los);
    return () => { weg(); el.removeEventListener("scroll", lies); el.removeEventListener("touchstart", halt); el.removeEventListener("touchend", los); el.removeEventListener("touchcancel", los); };
  }, [namen.length]);
  const pfeil = (i: number, wort: string, d: string) => <button type="button" aria-label={wort} onClick={() => zu(i)}><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg></button>;
  return (
    <>
      <div ref={reihe}>{children}</div>
      <nav className={s.slider} data-steht={!an || hand || undefined}>
        <span>{namen.map((name, i) => <button key={name} type="button" aria-label={name} aria-current={i === n || undefined} onClick={() => zu(i)}><i>{i === n && <u className={s.lauf} onAnimationEnd={() => zu(n + 1)} />}</i></button>)}</span>
        {pfeil(n - 1, zurueck, "M12 4.5 6.5 10l5.5 5.5")}{pfeil(n + 1, vor, "M8 4.5 13.5 10 8 15.5")}
      </nav>
    </>
  );
}
