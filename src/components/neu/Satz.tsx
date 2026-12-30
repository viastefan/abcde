"use client";

import { useEffect, useRef } from "react";
import s from "./neu.module.css";

/**
 * Überschrift aus flüssigem Glas (Stefan, 30.12.2026): Ein Satz nach dem anderen, bis zu vier Zeilen, immer mit Punkt. Der alte zerläuft wie Wasser,
 * der neue fließt als buntes Glas zusammen und wird dann zu fester Schrift. Steht die Maus darauf, bleibt der Satz stehen.
 * Vorgelesen und gefunden wird immer der erste Satz; bei reduzierter Bewegung steht nur er da.
 */
export default function Satz({ saetze }: { saetze: string[] }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const h = ref.current!, teile = [...h.querySelectorAll<HTMLElement>("[data-satz]")], w = [...h.querySelectorAll("feDisplacementMap")];
    const tinte = h.querySelector("feFuncA")!, weich = h.querySelector("feGaussianBlur")!, unruhe = h.querySelector("feTurbulence")!;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
    let nr = 0, phase = 0, zeit = 0, vorher = 0, bild = 0, sichtbar = true, halt = false, takt = 0;
    const feld = h.closest<HTMLElement>("section")!, rueck = () => feld.style.setProperty("--frei", String(Number(h.dataset.zeilen) - teile[nr].children.length)); // Zeilen, die der Satz nicht braucht
    const AUS = 0.55, EIN = 1.5;
    /** x: 1 flüssig, 0 fest. */
    const setzen = (el: HTMLElement, x: number, rein: boolean) => {
      if (x <= 0) { el.style.filter = ""; el.style.opacity = ""; [...el.children].forEach((z) => ((z as HTMLElement).style.cssText = "")); return; }
      const breit = el.offsetHeight / (el.children.length || 1);
      [1.15, 0.9, 0.65, 0.5].forEach((k, i) => w[i].setAttribute("scale", String(breit * k * x)));
      tinte.setAttribute("slope", String(Math.max(0, 1 - x * 1.7)));
      weich.setAttribute("stdDeviation", String(0.6 + x * 3));
      // Der Wechsel im Text zwingt Safari, das Bild neu zu rechnen.
      takt = 1 - takt;
      el.style.filter = `url(#neu-glas) opacity(${takt ? 1 : 0.999})`;
      [...el.children].forEach((z, i) => {
        const y = rein ? Math.max(0, Math.min(1, (1 - x) * 2.1 - i * 0.22)) : 1 - x;
        (z as HTMLElement).style.opacity = String(y);
        (z as HTMLElement).style.transform = `translateY(${(rein ? 1 - y : -(1 - y) * 0.6) * 0.32}em)`;
      });
    };
    const lauf = (jetzt: number) => {
      const dt = Math.min((jetzt - vorher) / 1000, 0.05);
      vorher = jetzt;
      if (phase || !halt) zeit += dt;
      const el = teile[nr];
      if (phase === 0 && zeit > 2.6 + el.children.length * 0.55) { phase = 1; zeit = 0; unruhe.setAttribute("seed", String(Math.floor(Math.random() * 90))); }
      else if (phase === 1) {
        const x = zeit / AUS;
        if (x < 1) setzen(el, x * x, false);
        else { setzen(el, 0, false); delete el.dataset.an; nr = (nr + 1) % teile.length; teile[nr].dataset.an = ""; rueck(); phase = 2; zeit = 0; setzen(teile[nr], 1, true); }
      } else if (phase === 2) {
        const x = 1 - Math.min(1, zeit / EIN);
        setzen(el, x * x * (3 - 2 * x), true);
        if (x <= 0) { phase = 0; zeit = 0; }
      }
      bild = requestAnimationFrame(lauf);
    };
    const schalten = () => { cancelAnimationFrame(bild); if (ruhig.matches || !sichtbar || document.hidden) return; vorher = performance.now(); bild = requestAnimationFrame(lauf); };
    const drauf = () => { halt = true; }, weg = () => { halt = false; };
    const blick = new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; schalten(); });
    blick.observe(h);
    h.addEventListener("pointerenter", drauf); h.addEventListener("pointerleave", weg);
    document.addEventListener("visibilitychange", schalten); ruhig.addEventListener("change", schalten);
    return () => { cancelAnimationFrame(bild); blick.disconnect(); h.removeEventListener("pointerenter", drauf); h.removeEventListener("pointerleave", weg); document.removeEventListener("visibilitychange", schalten); ruhig.removeEventListener("change", schalten); };
  }, []);
  return (
    <h1 ref={ref} className={s.satz} data-zeilen={Math.max(...saetze.map((x) => x.split("|").length))} aria-label={saetze[0].replaceAll("|", " ")}>
      {saetze.map((x, i) => <span key={x} aria-hidden data-satz data-an={i === 0 ? "" : undefined}>{x.split("|").map((z) => <span key={z}>{z}</span>)}</span>)}
      <svg width="0" height="0" aria-hidden focusable="false">
        <filter id="neu-glas" x="-15%" y="-25%" width="130%" height="150%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".007 .016" numOctaves="2" seed="4" result="n" />
          {/* Drei Ränder in Nellos Farben, jeder anders gebrochen */}
          <feDisplacementMap in="SourceAlpha" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G" result="a" />
          <feDisplacementMap in="SourceAlpha" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G" result="b" />
          <feDisplacementMap in="SourceAlpha" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G" result="c" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G" result="d" />
          <feFlood floodColor="#6cc0ff" floodOpacity=".8" /><feComposite in2="a" operator="in" result="fa" />
          <feFlood floodColor="#1d45b8" floodOpacity=".8" /><feComposite in2="b" operator="in" result="fb" />
          <feFlood floodColor="#f79fd3" floodOpacity=".85" /><feComposite in2="c" operator="in" result="fc" />
          <feComponentTransfer in="d" result="t"><feFuncA type="linear" slope="1" /></feComponentTransfer>
          {/* Glanz auf der gewölbten Oberfläche */}
          <feGaussianBlur in="c" stdDeviation="2" result="h" />
          <feSpecularLighting in="h" surfaceScale="5" specularConstant="1.1" specularExponent="22" lightingColor="#fff" result="g"><feDistantLight azimuth="235" elevation="48" /></feSpecularLighting>
          <feComposite in="g" in2="c" operator="in" result="gl" />
          <feMerge><feMergeNode in="fa" /><feMergeNode in="fb" /><feMergeNode in="fc" /><feMergeNode in="gl" /><feMergeNode in="t" /></feMerge>
        </filter>
      </svg>
    </h1>
  );
}
