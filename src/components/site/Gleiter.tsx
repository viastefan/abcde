"use client";

import { useEffect, useRef } from "react";

/**
 * Die weiße Fläche eines Umschalters, die zum gewählten Reiter gleitet (Stefan, 28.12.2026: „Tabschalter noch cleaner").
 * Kommt als erstes Kind in die Reihe und richtet sich nach dem Geschwister mit `is-on`. Bis sie sitzt, zeigt CSS die Fläche am Knopf selbst.
 */
export default function Gleiter() {
  const ref = useRef<HTMLElement>(null);
  const richte = () => {
    const e = ref.current, reihe = e?.parentElement, an = reihe?.querySelector<HTMLElement>(":scope > .is-on");
    if (!e || !reihe || !an || !an.offsetWidth) return;
    e.style.width = `${an.offsetWidth}px`; e.style.height = `${an.offsetHeight}px`; e.style.transform = `translate(${an.offsetLeft}px, ${an.offsetTop}px)`;
    if (!reihe.dataset.gleit) { reihe.dataset.gleit = "da"; requestAnimationFrame(() => requestAnimationFrame(() => { reihe.dataset.gleit = "an"; })); }
  };
  useEffect(richte);
  useEffect(() => {
    const reihe = ref.current?.parentElement;
    if (!reihe) return;
    const ro = new ResizeObserver(richte);
    ro.observe(reihe); reihe.querySelectorAll("button").forEach((b) => ro.observe(b));
    return () => ro.disconnect();
  }, []);
  return <i ref={ref} className="sw-gleit" aria-hidden />;
}
