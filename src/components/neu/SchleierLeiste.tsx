"use client";

import { useEffect, useRef } from "react";
import s from "./kopf.module.css";

/**
 * Steht ein Fenster offen und die Seite dahinter ist abgedunkelt, dunkeln Uhr und Akku mit (Stefan, 31.12.2026: „Design Bug, wenn der Drag Handler offen ist").
 * Safari ab iOS 26 behält bei einem Schleier über die ganze Fläche absichtlich die alte Farbe der Leiste (WebKit, LocalFrameView::fixedContainerEdges, `preferExistingColor`). Darum liegt über dem Schleier ein eigener schmaler Streifen,
 * der genau die abgedunkelte Farbe des Kopfs trägt; unten für die Adresszeile derselbe. Beide malen nichts (kopf.module.css), Safari liest nur ihre Farbe. Ältere iPhones und Android lesen `theme-color`.
 * Gehört neben jeden Schleier der Website; `deckt` und `farbe` sind die Werte des Schleiers, `bisUnten` heißt: das Fenster selbst reicht bis an den unteren Rand.
 */
export default function SchleierLeiste({ deckt = 0.17, farbe = [12, 18, 42], bisUnten }: { deckt?: number; farbe?: [number, number, number]; bisUnten?: boolean }) {
  const oben = useRef<HTMLElement>(null), unten = useRef<HTMLElement>(null), [r, g, b] = farbe;
  useEffect(() => {
    const kopf = document.querySelector<HTMLElement>("[data-neu-kopf]"), meta = document.querySelector<HTMLMetaElement>("meta[data-leiste]");
    if (!kopf) return;
    const ton = () => getComputedStyle(kopf).getPropertyValue("--leiste").trim(); // am Rechner leer
    const dunkel = (hex: string) => {
      const h = hex.length === 4 ? hex.replace(/[^#]/g, "$&$&") : hex;
      return `#${[r, g, b].map((x, i) => Math.round(parseInt(h.slice(1 + i * 2, 3 + i * 2), 16) * (1 - deckt) + x * deckt).toString(16).padStart(2, "0")).join("")}`;
    };
    let jetzt = "";
    const setzen = () => {
      const c = ton(); if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) return;
      const d = dunkel(c); if (meta) meta.content = d; if (d === jetzt) return; jetzt = d;
      // Safari liest nur neu, wenn ein festes Element dazukommt: kurz aus- und wieder einhängen (wie in Leiste.tsx).
      for (const [e, f] of [[oben.current, d], [unten.current, dunkel("#ffffff")]] as const) { if (!e) continue; e.style.display = "none"; e.style.backgroundColor = f; void e.offsetHeight; e.style.display = "block"; }
    };
    setzen();
    const blick = new MutationObserver(setzen); blick.observe(kopf, { attributes: true, attributeFilter: ["data-oben"] });
    return () => { blick.disconnect(); if (meta && ton()) meta.content = ton(); };
  }, [deckt, r, g, b]);
  return <><i ref={oben} className={s.schatten} aria-hidden />{!bisUnten && <i ref={unten} className={s.schatten} data-unten aria-hidden />}</>;
}
