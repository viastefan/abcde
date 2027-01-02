"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { nahe } from "@/lib/nahe";
import NeuApp, { ANSICHTEN, ZEICHEN, type Ansicht, type AppTexte } from "./NeuApp";
import s from "./einblick.module.css";

/** Bildschirme der iPhone-App: Aufnahmen aus dem Prüfstand der App (.github/workflows/ios.yml), im letzten Reiter am Rechner drei nebeneinander. */
const TELEFON = "M6.5 2.5h7a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 5 16V4a1.5 1.5 0 0 1 1.5-1.5zM8.75 14.75h2.5";
const DREI = ["schicht", "tag", "zettel"];
const bild = (n: string) => `/media/neu/app/handy-${n}.webp?v=6`;
const useSofort = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Reiter und Fenster (NeuEinblick.tsx). Die Reiter und die Leiste in der App zeigen immer dieselbe Ansicht. Solange niemand hineingreift, führt die App sich selbst vor und die Reiter wandern mit;
 * wer einen Reiter wählt, bleibt dort und sieht nur diese Ansicht. Am Handy steht im selben Rahmen ein echtes iPhone mit der App, wie auf /reinigung (Stefan, 02.01.2027); die Ansichten wechseln von selbst, bis jemand tippt.
 */
export default function Einblick({ t, locale, aria, wahl, reiter }: { t: AppTexte; locale: string; aria: string; wahl: string; reiter: string[] }) {
  const [ansicht, setAnsicht] = useState<Ansicht>("heute"), [handy, setHandy] = useState(false), [griff, setGriff] = useState(0), [an, setAn] = useState(false), [schmal, setSchmal] = useState(false);
  const leiste = useRef<HTMLDivElement>(null), rahmen = useRef<HTMLDivElement>(null);
  const nr = handy ? 4 : ANSICHTEN.indexOf(ansicht);

  useEffect(() => nahe(rahmen.current!, setAn, "-22% 0px"), []);
  useEffect(() => { const m = window.matchMedia("(max-width: 820px)"), f = () => { setSchmal(m.matches); if (m.matches) setHandy(false); }; f(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  // Das weiße Feld gleitet unter den gewählten Reiter.
  useSofort(() => {
    const l = leiste.current!, k = l.querySelectorAll<HTMLElement>("button"), legen = () => { const b = k[nr]; l.style.setProperty("--x", `${b.offsetLeft}px`); l.style.setProperty("--b", `${b.offsetWidth}px`); };
    legen(); const r = new ResizeObserver(legen); r.observe(l); return () => r.disconnect();
  }, [nr]);
  // Handy: weiterblättern, solange der Rahmen zu sehen ist und niemand gewählt hat.
  useEffect(() => {
    if (!schmal || !an || griff || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const i = window.setInterval(() => setAnsicht((a) => ANSICHTEN[(ANSICHTEN.indexOf(a) + 1) % 4]), 4200); return () => window.clearInterval(i);
  }, [schmal, an, griff]);

  const waehle = (i: number) => { setGriff((g) => g + 1); setHandy(i === 4); if (i < 4) setAnsicht(ANSICHTEN[i]); };
  return (
    <>
      <div ref={leiste} className={s.reiter} role="group" aria-label={wahl}><i aria-hidden />{reiter.map((r, i) => <button key={r} type="button" aria-pressed={i === nr} onClick={() => waehle(i)}><span aria-hidden><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={i < 4 ? ZEICHEN[ANSICHTEN[i]] : TELEFON} /></svg></span>{r}</button>)}</div>
      <div ref={rahmen} className={s.rahmen} data-handy={handy || undefined}>
        <div className={s.fenster} data-neu-fenster role="group" aria-label={aria} inert={handy}><NeuApp t={t} locale={locale} ansicht={ansicht} setAnsicht={setAnsicht} an={an && !handy && !schmal} griff={griff} /></div>
        <div className={s.drei} aria-hidden>{DREI.map((n) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={n} src={bild(n)} alt="" width={780} height={1696} loading="lazy" draggable={false} />)}</div>
        <div className={s.telefon} role="img" aria-label={aria}><span className="iph18"><span className="iph18-glas">{ANSICHTEN.map((n) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={n} src={bild(n)} alt="" width={780} height={1688} loading="lazy" decoding="async" draggable={false} data-da={n === ansicht || undefined} />)}</span></span></div>
      </div>
    </>
  );
}
