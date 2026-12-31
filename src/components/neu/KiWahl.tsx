"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import { SFlach } from "@/components/Logo";
import s from "./kasten.module.css";

/**
 * Wer antwortet? Über dem Gespräch hängen Nello und die KI-Dienste, die man mit Stundello verbinden kann. Mit jeder Runde ist ein anderer dran, antippen geht auch (Stefan, 31.12.2026: „dass die Antwort auch aus der gewünschten Konnektor-KI kommen kann, deutlich“).
 * Alles in der Bühne läuft in CSS mit demselben Takt; beginnt die Frage von vorn, rückt die Wahl weiter. Beim Antippen springen alle Bewegungen gemeinsam auf Anfang.
 */
const KI: [BrandId | "nello", string, string][] = [["nello", "Nello", "#0a74e8"], ["claude", "Claude", "#d97757"], ["openai", "ChatGPT", "#141414"], ["gemini", "Gemini", "#6d5fd3"]];
/** Nello und ChatGPT hängen höher, Claude und Gemini tiefer. */
const hoehe = (i: number) => (i % 2 ? "7px" : "-7px");
export default function KiWahl({ links, rechts, frage, antwort, denkt, bild, texte }: { links: ReactNode; rechts: ReactNode; frage: string; antwort: string; denkt: ReactNode; bild: ReactNode; texte: { wahl: string; von: string; plan: string; verbunden: string } }) {
  const [n, setN] = useState(1), feld = useRef<HTMLDivElement>(null), fest = useRef(false), [id, name, farbe] = KI[n];
  const waehle = (i: number) => { fest.current = true; setN(i); feld.current?.getAnimations?.({ subtree: true }).forEach((a) => { a.currentTime = 0; }); };
  const zeichen = (k: BrandId | "nello", g: number) => (k === "nello" ? <span className={s.nelloS}><SFlach /></span> : <BrandLogo id={k} size={g} />);
  return (
    <div ref={feld} className={s.buehne} onAnimationIteration={(e) => { if (e.target instanceof HTMLElement && e.target.hasAttribute("data-frage") && !fest.current) setN((x) => (x + 1) % KI.length); }}>
      {links}
      <div className={s.mitte} style={{ "--ki": farbe } as CSSProperties}>
        <div className={s.kis} role="radiogroup" aria-label={texte.wahl} style={{ "--n": n, "--vn": hoehe(n) } as CSSProperties}>
          {KI.map(([k, na, f], i) => <button key={k} type="button" role="radio" aria-checked={i === n} aria-label={na} title={na} style={{ "--ki": f, "--v": hoehe(i) } as CSSProperties} onClick={() => waehle(i)}>{zeichen(k, 20)}<u /></button>)}
        </div>
        <div className={`${s.blatt} ${s.chat}`} aria-hidden>
          <header key={id}>{id === "nello" ? bild : <i className={s.marke}>{zeichen(id, 21)}</i>}<span><b>{name}</b><small>{id === "nello" ? texte.plan : texte.verbunden}</small></span></header>
          <p className={s.ich} data-frage>{frage}</p>
          {/* Zweimal derselbe Verlauf: der erste hält unsichtbar die volle Höhe, im zweiten schiebt die Antwort die Zeile nach unten. So wächst das Feld am Handy nie und schneidet nichts ab. */}
          <div className={s.verlauf}>{[0, 1].map((i) => <div key={i} data-platz={!i || undefined}><span className={s.auf}><span><p>{antwort}<em key={id}>{zeichen(id, 13)}{texte.von.replace("{ki}", name)}</em></p></span></span><small>{i ? denkt : "\u00a0"}</small></div>)}</div>
        </div>
      </div>
      {rechts}
    </div>
  );
}
