"use client";

import { useEffect, useState, type ReactNode } from "react";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import Ziffern from "./Ziffern";
import s from "./haus.module.css";

export type Stunde = { um: string; h: string; p: string };
/** Je Uhrzeit ein Foto, dazu die Lage im Bild. `oben` zeigt den oberen Teil, damit das Gesicht über der Karte steht und kein Namensschild zu lesen ist. */
const FOTOS: { src: string; lage?: string; oben?: boolean }[] = [
  { src: "/media/neu/tag/1.webp" }, { src: "/photos/team-eingang.webp", lage: "25% 0" }, { src: "/media/neu/tag/3.webp" }, { src: "/media/neu/tag/4.webp" }, { src: "/media/neu/tag/5.webp", oben: true }, { src: "/media/neu/tag/6.webp" },
];

/** Ein Dienstag am Haus (Stefan, 31.12.2026): eine ruhige Fläche, Uhrzeit groß, dazu was gerade passiert; rechts schiebt sich zu jeder Uhrzeit ein echtes Foto herein, davor läuft die passende Karte aus der App (Grafiken.tsx). Kein 3D-Modell mehr („Motion Design wie Startseite"). Läuft von selbst, die Zeiten unten lassen sich antippen. */
export default function Haus({ tag, name, karten }: { tag: Stunde[]; name: string; /** je Uhrzeit die laufende Karte aus der App */ karten: ReactNode[] }) {
  const { ref, visible } = useInView<HTMLDivElement>(0.3);
  const [an, setAn] = useState(0), [hand, setHand] = useState(false), [da, setDa] = useState(false);
  useEffect(() => { if (visible) setDa(true); if (!visible || hand || prefersReducedMotion()) return; const w = setTimeout(() => setAn((a) => (a + 1) % tag.length), 5200); return () => clearTimeout(w); }, [visible, hand, an, tag.length]);
  return (
    <div ref={ref} className={s.haus} role="group" aria-label={name}>
      <div className={s.film} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {tag.map((x, i) => (da || !i ? <img key={x.um} src={FOTOS[i].src} width={907} height={1067} alt="" style={{ objectPosition: FOTOS[i].lage }} data-oben={FOTOS[i].oben} data-an={i === an || undefined} data-weg={i === (an - 1 + tag.length) % tag.length || undefined} decoding="async" draggable={false} /> : null))}
      </div>
      <div className={s.karten} aria-hidden>{karten.map((x, i) => <div key={i} data-an={i === an || undefined}>{(da || !i) && i === an ? x : null}</div>)}</div>
      <div className={s.text}>
        <div className={s.uhr} aria-hidden><Ziffern wert={tag[an].um} /></div>
        <div className={s.saetze}>{tag.map((x, i) => <div key={x.um} data-an={i === an || undefined}><h3><span className="sr-only">{x.um} </span>{x.h}</h3><p>{x.p}</p></div>)}</div>
      </div>
      <div className={s.zeiten}>{tag.map((x, i) => <button key={x.um} type="button" aria-pressed={i === an} aria-label={`${x.um} ${x.h}`} onClick={() => { setHand(true); setAn(i); }}>{x.um}</button>)}</div>
    </div>
  );
}
