"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Echter App-Ausschnitt (Stefan, 15.12.2026, 21:44): kein Foto, kein Handy,
 * kein Mockup. Die Demo der echten App läuft im Fenster der Desktop-Ansicht,
 * alles darin ist anklickbar. Sie lädt erst, wenn der Abschnitt im Bild ist.
 * Demo-Daten und Sitzung: /demo-start (Beispiel-Firma, keine echten Konten).
 */
const W = 1120;
const H = 720;

export default function AppAusschnitt({ als, tab, section, vorschau }: { als: "lead" | "worker"; tab?: string; section?: string; vorschau?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [sichtbar, setSichtbar] = useState(false);
  // Mehrere Fenster übereinander: das neue lädt unsichtbar und blendet erst weich ein, das alte bleibt bis dahin stehen.
  const [frames, setFrames] = useState<{ id: number; src: string; ready: boolean }[]>([]);
  const zaehler = useRef(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / W));
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => setSichtbar(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => { ro.disconnect(); io.disconnect(); };
  }, []);

  const src = `/demo-start?as=${als}&ganz=1&fest=1${tab ? `&tab=${tab}` : ""}${section ? `&section=${section}` : ""}`;

  useEffect(() => {
    if (!sichtbar) return;
    setFrames((f) => (f.length && f[f.length - 1].src === src ? f : [...f, { id: ++zaehler.current, src, ready: false }]));
  }, [sichtbar, src]);

  const geladen = (id: number) => {
    setTimeout(() => {
      setFrames((f) => f.map((x) => (x.id === id ? { ...x, ready: true } : x)));
      // altes Fenster erst nach dem Einblenden entfernen
      setTimeout(() => setFrames((f) => { const i = f.findIndex((x) => x.id === id); return i > 0 ? f.slice(i) : f; }), 1200);
    }, 900);
  };
  const bereit = frames.some((f) => f.ready);

  return (
    <div ref={box} className="ap" style={{ aspectRatio: `${W} / ${H}` }}>
      {vorschau && !bereit && <img className="ap-vor" src={vorschau} alt="" />}
      {frames.map((f) => (
        <iframe
          key={f.id}
          src={f.src}
          title="Stundello App"
          className={f.ready ? "is-on" : ""}
          style={{ width: W, height: H, transform: `scale(${scale})` }}
          onLoad={() => geladen(f.id)}
          allow="fullscreen"
        />
      ))}
      {!bereit && !vorschau && <span className="ap-lade" aria-hidden />}
    </div>
  );
}
