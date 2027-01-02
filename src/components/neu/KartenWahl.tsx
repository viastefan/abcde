"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./motion.module.css";

/** Die drei Karten „Vom Plan bis zum Lohn": am Rechner nebeneinander, am Handy eine Reihe zum Wischen mit drei Tasten darüber (Stefan, 02.01.2027: am Handy war der Anfang zu langweilig). Die Tasten folgen dem Wischen und springen zur Karte. */
export default function KartenWahl({ namen, children }: { namen: string[]; children: ReactNode }) {
  const reihe = useRef<HTMLDivElement>(null), [n, setN] = useState(0);
  const schritt = () => { const el = reihe.current, a = el?.children[0] as HTMLElement | undefined, b = el?.children[1] as HTMLElement | undefined; return a && b ? b.offsetLeft - a.offsetLeft : 0; };
  useEffect(() => {
    const el = reihe.current; if (!el) return;
    const lies = () => { const w = schritt(); if (w > 0) setN(Math.max(0, Math.min(namen.length - 1, Math.round(el.scrollLeft / w)))); };
    el.addEventListener("scroll", lies, { passive: true }); return () => el.removeEventListener("scroll", lies);
  }, [namen.length]);
  return (
    <>
      <span className={s.wahl} role="tablist">{namen.map((name, i) => <button key={name} type="button" role="tab" aria-selected={i === n} onClick={() => reihe.current?.scrollTo({ left: i * schritt(), behavior: "smooth" })}>{name}</button>)}</span>
      <div ref={reihe}>{children}</div>
    </>
  );
}
