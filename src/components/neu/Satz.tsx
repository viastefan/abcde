"use client";

import { useEffect, useRef } from "react";
import s from "./neu.module.css";

/**
 * Überschrift der neuen Startseite: Ein Satz nach dem anderen, bis zu vier Zeilen, immer mit Punkt.
 * Ruhiger Wechsel (Stefan, 30.12.2026: „nicht so Wasser animieren, alles seriöser"): der alte Satz blendet aus, der neue kommt Zeile für Zeile weich von unten. Kein Zerfließen, keine Farben.
 * Steht die Maus darauf, bleibt der Satz stehen. Vorgelesen und gefunden wird immer der erste Satz; bei reduzierter Bewegung steht nur er da.
 */
export default function Satz({ saetze }: { saetze: string[] }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const h = ref.current!, teile = [...h.querySelectorAll<HTMLElement>("[data-satz]")];
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
    const feld = h.closest<HTMLElement>("section")!;
    let nr = 0, zeit = 0, sichtbar = true, halt = false, wechselt = false, takt = 0, raus: Animation[] = [];
    const zeilen = (el: HTMLElement) => [...el.children] as HTMLElement[];
    const wechsel = () => {
      wechselt = true;
      const alt = teile[nr];
      raus = zeilen(alt).map((z) => z.animate([{ opacity: 1, transform: "none", filter: "blur(0)" }, { opacity: 0, transform: "translateY(-.1em)", filter: "blur(5px)" }], { duration: 380, easing: "ease-in", fill: "forwards" }));
      raus[0].onfinish = () => {
        delete alt.dataset.an; raus.forEach((x) => x.cancel());
        for (let i = 0; i < teile.length; i++) { nr = (nr + 1) % teile.length; if (teile[nr].offsetParent) break; } // am Handy sind nur die Sätze mit höchstens zwei Zeilen im Spiel (neu.module.css), die übrigen stehen auf display: none
        const neu = teile[nr];
        neu.dataset.an = "";
        feld.style.setProperty("--frei", String(Number(h.dataset.zeilen) - neu.children.length)); // Zeilen, die der Satz nicht braucht
        zeilen(neu).forEach((z, i) => z.animate([{ opacity: 0, transform: "translateY(.24em)", filter: "blur(7px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }], { duration: 760, delay: i * 90, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
        zeit = 0; wechselt = false;
      };
    };
    const tick = () => {
      if (ruhig.matches || !sichtbar || document.hidden || halt || wechselt) return;
      zeit += 0.2;
      if (zeit > 3.2 + teile[nr].children.length * 0.55) wechsel();
    };
    takt = window.setInterval(tick, 200);
    const drauf = () => { halt = true; }, weg = () => { halt = false; };
    const blick = new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; });
    blick.observe(h);
    h.addEventListener("pointerenter", drauf); h.addEventListener("pointerleave", weg);
    return () => { window.clearInterval(takt); blick.disconnect(); h.removeEventListener("pointerenter", drauf); h.removeEventListener("pointerleave", weg); };
  }, []);
  return (
    <h1 ref={ref} className={s.satz} data-zeilen={Math.max(...saetze.map((x) => x.split("|").length))} aria-label={saetze[0].replaceAll("|", " ")}>
      {saetze.map((x, i) => <span key={x} aria-hidden data-satz data-an={i === 0 ? "" : undefined}>{x.split("|").map((z) => <span key={z}>{z}</span>)}</span>)}
    </h1>
  );
}
