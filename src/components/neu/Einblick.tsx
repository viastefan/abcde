"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { nahe } from "@/lib/nahe";
import NeuApp, { ANSICHTEN, type Ansicht, type AppTexte } from "./NeuApp";
import s from "./einblick.module.css";

/** Bildschirme der iPhone-App: Aufnahmen aus dem Prüfstand der App (.github/workflows/ios.yml). Am Handy je Reiter einer, am Rechner im letzten Reiter drei nebeneinander. */
const SCHIRM: Record<Ansicht, string> = { heute: "heute", plan: "plan", team: "team", objekte: "objekte" }, DREI = ["schicht", "tag", "zettel"];
const bild = (n: string) => `/media/neu/app/handy-${n}.webp?v=6`;
const useSofort = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Reiter und Fenster (NeuEinblick.tsx). Die Reiter und die Leiste in der App zeigen immer dieselbe Ansicht. Solange niemand hineingreift, führt die App sich selbst vor und die Reiter wandern mit;
 * wer einen Reiter wählt, bleibt dort und sieht nur diese Ansicht. Am Handy stehen im selben Rahmen die Bildschirme der iPhone-App; sie wechseln von selbst, bis jemand tippt.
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
      <div ref={leiste} className={s.reiter} role="group" aria-label={wahl}><i aria-hidden />{reiter.map((r, i) => <button key={r} type="button" aria-pressed={i === nr} onClick={() => waehle(i)}>{r}</button>)}</div>
      <div ref={rahmen} className={s.rahmen} data-handy={handy || undefined}>
        <div className={s.fenster} data-neu-fenster role="group" aria-label={aria} inert={handy}><NeuApp t={t} locale={locale} ansicht={ansicht} setAnsicht={setAnsicht} an={an && !handy && !schmal} griff={griff} /></div>
        <div className={s.drei} aria-hidden>{DREI.map((n) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={n} src={bild(n)} alt="" width={780} height={1696} loading="lazy" draggable={false} />)}</div>
        <div className={s.schirm} role="img" aria-label={aria} style={{ "--nr": nr } as CSSProperties}>{ANSICHTEN.map((n) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={n} src={bild(SCHIRM[n])} alt="" width={780} height={1696} loading="lazy" draggable={false} data-da={n === ansicht || undefined} />)}</div>
      </div>
    </>
  );
}
