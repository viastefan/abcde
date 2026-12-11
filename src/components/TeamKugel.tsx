"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Portrait-Kugel der Website (Muster: die Community-Kugel von
 * forma-si.de — für Schifta adaptiert: eigene Porträts, Farbwelt
 * Weiß/Blau/Violett, kein Orange). 24 echte Portrait-Fotos
 * (Unsplash, Nachweis in public/kugel/CREDITS.md — Symbolbilder,
 * keine Kunden) ordnen sich als überlappendes Cluster (Fibonacci-
 * Gitter, fester Seed → Server- und Client-Render identisch).
 *
 * Interaktion wie im Vorbild: Hover lässt einen Kreis ×1,17 wachsen,
 * Klick/Tap löst einen Pop (×1,30) mit ausklingendem Ring aus.
 * Beim Ins-Bild-Scrollen fahren die Kreise aus einer Streuposition
 * ein (nur mit JS und ohne Reduced Motion; sonst steht das Cluster
 * ruhig da). Mobil zählt der Tap, kein Hover nötig.
 */
const N = 24;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Kreis = {
  tx: number;
  ty: number;
  scx: number;
  scy: number;
  d: number;
  to: number;
  so: number;
  dly: number;
  zi: number;
  bild: number;
};

const kreise: Kreis[] = (() => {
  const rnd = mulberry32(20261211);
  const bilder = Array.from({ length: N }, (_, i) => i + 1);
  for (let i = bilder.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [bilder[i], bilder[j]] = [bilder[j], bilder[i]];
  }
  return Array.from({ length: N }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / N);
    const winkel = i * GOLDEN;
    const z = 1 - r * r;
    return {
      tx: 50 + 42 * r * Math.cos(winkel),
      ty: 50 + 40 * r * Math.sin(winkel),
      scx: Math.round((rnd() - 0.5) * 340),
      scy: Math.round((rnd() - 0.5) * 260),
      d: Math.round(46 + 50 * z),
      to: Math.round((0.6 + 0.4 * z) * 100) / 100,
      so: Math.round((0.25 + rnd() * 0.4) * 100) / 100,
      dly: Math.round(r * 0.18 * 1000) / 1000,
      zi: Math.round(z * 10),
      bild: bilder[i],
    };
  });
})();

export default function TeamKugel() {
  const ref = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);
  const [armed, setArmed] = useState(false);
  const [pop, setPop] = useState<number | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setEntered(true);
      return;
    }
    // Erst Streuposition einnehmen (ein Frame), dann bei Sichtbarkeit
    // einsammeln — ohne JS steht das Cluster von Anfang an geordnet da.
    setArmed(true);
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setEntered(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const onPop = (i: number) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setPop(i);
    window.setTimeout(() => setPop((cur) => (cur === i ? null : cur)), 560);
  };

  return (
    <div
      ref={ref}
      className="kugel__stage"
      role="img"
      aria-label="Portrait-Fotos vieler verschiedener Menschen als lockeres Cluster — Symbolbilder für die Teams, die mit Schifta arbeiten"
    >
      <div className="kugel__disc">
        {kreise.map((c, i) => (
          <span
            key={i}
            className={`kugel__c${armed && !entered ? " kugel__c--scatter" : ""}${pop === i ? " kugel__c--pop" : ""}`}
            style={
              {
                left: `${c.tx}%`,
                top: `${c.ty}%`,
                width: c.d,
                height: c.d,
                opacity: c.to,
                zIndex: c.zi,
                transitionDelay: entered ? `${c.dly}s` : "0s",
                "--scx": `${c.scx}px`,
                "--scy": `${c.scy}px`,
                "--so": c.so,
                "--to": c.to,
              } as React.CSSProperties
            }
            onClick={() => onPop(i)}
          >
            <span className="kugel__img">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/kugel/p${String(c.bild).padStart(2, "0")}.webp`}
                alt=""
                width={192}
                height={192}
                loading="lazy"
                decoding="async"
              />
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
