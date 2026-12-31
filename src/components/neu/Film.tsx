"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import g from "./seite.module.css";
import f from "./film.module.css";

/**
 * Film: eine Bühne, darunter die Schritte mit Laufbalken (Stefan, 31.12.2026). Läuft von selbst, solange man die Bühne sieht; ein Tipp auf einen Schritt oder ein Wisch übernimmt und hält an. Hält das Scrollen nicht auf.
 * `bild` ist ein gemaltes Bild (public/media/gemalt), `foto` ein Foto über die ganze Bühne.
 */
export type FilmTeil = { k: string; h: string; p?: string; bild?: string; lage?: string; foto?: string; szene?: ReactNode };

export default function Film({ teile, name, dauer = 5.4, hoch }: { teile: FilmTeil[]; name: string; dauer?: number; hoch?: boolean }) {
  const raum = useRef<HTMLDivElement>(null), wisch = useRef<[number, number] | null>(null), N = teile.length;
  const [n, setN] = useState(0), [da, setDa] = useState(false), [hand, setHand] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setDa(e.isIntersecting), { threshold: 0.3 });
    io.observe(raum.current!);
    return () => io.disconnect();
  }, []);
  const zu = (k: number) => { setHand(true); setN((k + N) % N); };
  return (
    <div className={f.film} data-laeuft={(da && !hand) || undefined} style={{ "--n": N, "--dauer": `${dauer}s` } as CSSProperties} role="group" aria-label={name}>
      <div ref={raum} className={`${g.buehne} ${f.buehne}`} data-hoch={hoch || undefined}
        onPointerDown={(e) => { wisch.current = [e.clientX, e.clientY]; }}
        onPointerUp={(e) => { const w = wisch.current; wisch.current = null; if (!w) return; const dx = e.clientX - w[0]; if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(e.clientY - w[1]) * 1.4) zu(n + (dx < 0 ? 1 : -1)); }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {teile.map((x, k) => x.foto ? <img key={x.k} className={f.foto} data-an={k === n || undefined} src={x.foto} alt="" loading="lazy" decoding="async" draggable={false} style={{ objectPosition: x.lage }} /> : <span key={x.k} className={f.grund} data-an={k === n || undefined} style={{ "--bild": `url(/media/gemalt/${x.bild}.webp)`, "--lage": x.lage } as CSSProperties} aria-hidden />)}
        {teile.map((x, k) => <div key={x.k} className={f.szene} data-an={(da && k === n) || undefined} data-vorbei={k < n || undefined} aria-hidden>{x.szene}</div>)}
      </div>
      <div className={f.reiter}>
        {teile.map((x, k) => (
          <button key={x.k} type="button" aria-current={k === n ? "step" : undefined} data-voll={k < n || undefined} onClick={() => zu(k)}>
            <i><u onAnimationEnd={() => setN((v) => (v + 1) % N)} /></i>
            <span className={f.text}><b>{x.h}</b>{x.p && <span>{x.p}</span>}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
