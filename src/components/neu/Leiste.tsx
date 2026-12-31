"use client";

import { useEffect, useRef } from "react";
import s from "./kopf.module.css";

/**
 * Die Leiste mit Uhr und Akku am Handy trägt immer genau den Ton des Kopfs, nie Weiß (Stefan, 31.12.2026).
 * iPhone ab iOS 26 liest die Hintergrundfarbe des obersten festen Elements: das ist dieser schmale Streifen. Ältere iPhones und Android lesen `theme-color`: das wird hier nachgeführt, sobald sich der Ton ändert (oben, beim Scrollen, Menü offen).
 */
export default function Leiste() {
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    const e = el.current!, meta = document.createElement("meta"), kopf = e.parentElement!;
    meta.name = "theme-color"; meta.dataset.leiste = ""; document.head.appendChild(meta);
    const setzen = () => { const c = getComputedStyle(e).getPropertyValue("--leiste").trim(); if (c && meta.content !== c) meta.content = c; };
    const blick = new MutationObserver(setzen);
    blick.observe(kopf, { attributes: true, subtree: true, attributeFilter: ["class", "data-oben", "aria-expanded"] });
    setzen();
    return () => { blick.disconnect(); meta.remove(); };
  }, []);
  return <><i ref={el} className={s.leiste} data-leiste-ton aria-hidden /><i className={s.verlauf} aria-hidden /></>;
}
