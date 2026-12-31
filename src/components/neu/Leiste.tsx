"use client";

import { useEffect, useRef } from "react";
import s from "./kopf.module.css";

/**
 * Die Leiste mit Uhr und Akku am Handy trägt immer genau den Ton des Kopfs: ganz oben blau, beim Scrollen weiß wie sein Glas (Stefan, 31.12.2026).
 * iPhone ab iOS 26 liest die Hintergrundfarbe des obersten festen Elements: das ist dieser schmale Streifen. Es liest aber nur neu, wenn ein festes Element dazukommt oder verschwindet, nie bei einem reinen Farbwechsel; sonst bliebe oben das Blau vom Seitenanfang stehen. Darum wird der Streifen bei jedem neuen Ton kurz aus- und wieder eingehängt, zwischen zwei Bildern, also unsichtbar.
 * Ältere iPhones und Android lesen `theme-color`: das wird hier nachgeführt, sobald sich der Ton ändert (oben, beim Scrollen, Menü offen).
 */
export default function Leiste() {
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    const e = el.current!, meta = document.createElement("meta"), kopf = e.parentElement!;
    meta.name = "theme-color"; meta.dataset.leiste = ""; document.head.appendChild(meta);
    let ton = "";
    const setzen = () => {
      const c = getComputedStyle(e).getPropertyValue("--leiste").trim();
      if (!c || ton === c) return;
      ton = meta.content = c;
      e.style.display = "none"; void e.offsetHeight; e.style.display = "";
    };
    const blick = new MutationObserver(setzen);
    blick.observe(kopf, { attributes: true, subtree: true, attributeFilter: ["class", "data-oben", "aria-expanded"] });
    setzen();
    return () => { blick.disconnect(); meta.remove(); };
  }, []);
  return <><i ref={el} className={s.leiste} data-leiste-ton aria-hidden /><i className={s.verlauf} aria-hidden /><i className={s.glas} aria-hidden /></>;
}
