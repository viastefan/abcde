"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Iris from "./Iris";

const ROW = 60, KREISE = 40;

/**
 * Die Wege einer leeren Seite als Rad um Nello (Stefan, 31.12.2026, 23:03: „das Scrollen bewegen, die Auswahl aber immer mittig, eine Kurve nach außen
 * bei der Auswahl und verblassend nach oben und unten"). Die Mitte steht neben der Kugel am weitesten außen, die Nachbarn laufen auf einem Bogen um
 * sie herum. Ab drei Wegen dreht es endlos. Ein Klick öffnet den Weg; steht er noch nicht in der Mitte, rollt er erst dorthin. Vorbild: NelloEmpty.swift.
 */
export default function WayWheel({ title, ways }: { title: string; ways: { label: string; go: () => void }[] }) {
  const n = ways.length, endless = n > 2, count = endless ? n * KREISE : n, start = endless ? (n * KREISE) / 2 : 0;
  const box = useRef<HTMLDivElement>(null), list = useRef<HTMLUListElement>(null), [turns, setTurns] = useState(false), rest = useRef(0);
  const height = ROW * (n > 4 ? 5.2 : 3.5);

  const paint = () => {
    const at = (box.current?.scrollTop ?? 0) / ROW, rows = list.current?.children;
    if (!rows) return;
    for (let i = Math.max(0, Math.floor(at) - 4); i < Math.min(rows.length, at + 6); i += 1) {
      const d = i - at, far = Math.min(Math.abs(d), 4), s = (rows[i] as HTMLElement).style;
      s.transform = `translateX(${-far * far * 15}px) rotate(${Math.max(-3, Math.min(3, d)) * 5}deg) scale(${1 - far * 0.07})`;
      s.opacity = String(Math.max(0, 1 - far * 0.45));
      s.filter = far > 0.8 ? `blur(${(far - 0.8) * 1.3}px)` : "";
    }
  };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Beim Öffnen rollt das Rad einmal in seine Mitte: so sieht man, dass es sich drehen lässt.
    el.scrollTop = (start + (calm ? 0 : endless ? 2 : 1)) * ROW;
    paint();
    const id = calm ? 0 : window.setTimeout(() => el.scrollTo({ top: start * ROW, behavior: "smooth" }), 380);
    return () => window.clearTimeout(id);
  }, [start, endless]);
  useEffect(() => () => window.clearTimeout(rest.current), []);

  const open = (i: number) => {
    const el = box.current;
    if (!el) return;
    const far = Math.abs(el.scrollTop / ROW - i) > 0.4;
    if (far) el.scrollTo({ top: i * ROW, behavior: "smooth" });
    window.setTimeout(ways[i % n].go, far ? 380 : 0);
  };
  return (
    <div className="ne-rad">
      <div className="ne-mitte" style={{ height }}>
        {/* Unsichtbar so breit wie der längste Weg: Kugel und Wort stehen zusammen mittig. */}
        <div className="ne-breit" aria-hidden>{ways.map((w) => <b key={w.label}>{w.label}</b>)}</div>
        <div
          ref={box} className="ne-rolle" role="group" aria-label={title}
          onScroll={() => { paint(); setTurns(true); window.clearTimeout(rest.current); rest.current = window.setTimeout(() => setTurns(false), 420); }}
        >
          <ul ref={list} style={{ paddingBlock: (height - ROW) / 2 }}>
            {Array.from({ length: count }, (_, i) => {
              const real = i >= start && i < start + n;
              return <li key={i} aria-hidden={real ? undefined : true}><button type="button" tabIndex={real ? 0 : -1} onClick={() => open(i)} onFocus={() => real && box.current?.scrollTo({ top: i * ROW, behavior: "smooth" })}>{ways[i % n].label}</button></li>;
            })}
          </ul>
        </div>
        <span className="ne-kugel" onClick={() => open(Math.round((box.current?.scrollTop ?? 0) / ROW))}><Iris size={62} state={turns ? "analyzing" : "idle"} /></span>
      </div>
      <small>{title}</small>
    </div>
  );
}
