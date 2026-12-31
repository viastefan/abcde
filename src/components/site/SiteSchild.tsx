"use client";

import { useEffect, useState } from "react";
import { S_PATH } from "@/lib/brand-s";
import type { SignQr } from "@/lib/signs-qr";
import { useInView, prefersReducedMotion } from "./useInView";
import s from "./schild-site.module.css";

/**
 * Raum-Schild auf der Website (Stefan, 28.12.2026, 14:26: „minimal, richtig modern"): links ein Satz, rechts das Schild und eine Hand mit Handy.
 * Das Handy zeigt drei Schritte: Sterne, Meldung, behoben. Der Code ist echt und führt auf das Muster (/r/muster), das nichts speichert.
 * Die Texte (site.rs.*) kommen fertig übersetzt von der Seite, damit sie schon beim Laden in der richtigen Sprache stehen.
 */
const DAUER = [3400, 3400, 3800];

export default function SiteSchild({ qr, texte }: { qr: SignQr; texte: Record<string, string> }) {
  const { ref, visible } = useInView<HTMLElement>(0.35);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!visible || prefersReducedMotion()) return;
    const w = setTimeout(() => setI((x) => (x + 1) % 3), DAUER[i]);
    return () => clearTimeout(w);
  }, [visible, i]);
  const h = 5.4;
  /* eslint-disable @next/next/no-img-element */
  return (
    <section ref={ref} className={`${s.sek} site-keep`} aria-label={texte.h}>
      <div className={s.text}>
        <h2>{texte.h}</h2>
        <p>{texte.p}</p>
        <ol className={s.stufen}>
          {[1, 2, 3].map((n) => <li key={n}><button type="button" aria-pressed={i === n - 1} onClick={() => setI(n - 1)}><i>{i === n - 1 && visible && <u key={i} style={{ animationDuration: `${DAUER[i]}ms` }} />}</i>{texte[`step${n}`]}</button></li>)}
        </ol>
        <a className={s.los} href="/r/muster" target="_blank" rel="noopener">{texte.try}</a>
        <p className={s.scan}>{texte.scan}</p>
      </div>
      <div className={s.bild}>
        <div className={s.schild}>
          <svg className={s.gross} viewBox="0 0 758 1000" aria-hidden><path d={S_PATH} /></svg>
          <strong>{texte.signH}</strong>
          <p>{texte.signP}</p>
          <a href="/r/muster" target="_blank" rel="noopener" className={s.code} aria-label={texte.try}>
            <svg viewBox={`0 0 ${qr.n} ${qr.n}`} aria-hidden><path d={qr.d} fill="#141414" /><svg x={(qr.n - h * 0.758) / 2} y={(qr.n - h) / 2} width={h * 0.758} height={h} viewBox="0 0 758 1000"><path d={S_PATH} fill="#4b9bf0" /></svg></svg>
          </a>
          <span className={s.fuss}><b>{texte.room}</b>{texte.site}</span>
        </div>
        {/* Echte Hand mit echtem Telefon, freigestellt; auf dem Display steht die wirkliche Seite hinter dem Schild (Stefan, 31.12.2026). Bild: public/photos/HAND-CREDIT.md */}
        <div className={s.hand} aria-hidden data-i={visible ? i : -1}>
          {["", "-s1", "-s2", "-s3"].map((n) => <img key={n} src={`/media/neu/geraete/hand${n}.webp?v=3`} alt="" width={1500} height={1354} loading="lazy" decoding="async" draggable={false} />)}
        </div>
      </div>
    </section>
  );
}
