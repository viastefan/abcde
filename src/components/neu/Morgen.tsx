"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import { gesicht } from "./Gesichter";
import { Haken } from "./Szenen";
import Ziffern from "./Ziffern";
import g from "./seite.module.css";
import s from "./morgen.module.css";

/**
 * Bühne auf /reinigung (Stefan, 31.12.2026: „bau die Seite eindrucksvoller“): ein Haus vor Sonnenaufgang. Das Team geht Raum für Raum durch, das Licht geht an, wo gearbeitet wird, danach glänzt die Scheibe. Um acht ist es Tag und alles fertig.
 * Namen, Objekte und Zeiten sind Beispiele. Läuft nur im Bild, mit wenig Bewegung steht der fertige Morgen da.
 */
const REIHEN = 5, SPALTEN = 6;
/** Wer macht welche Reihen, ab wann (Minuten seit 5 Uhr) und wie lange je Raum. */
const TEAM = [
  { wer: "Marco", ort: "Büro am Stadtpark", im: "im", reihen: [0, 1], ab: 10, je: 12 },
  { wer: "Lena", ort: "Praxis Dr. Sommer", im: "in der", reihen: [2, 3], ab: 0, je: 10 },
  { wer: "Petra", ort: "Kita Sonnenhof", im: "in der", reihen: [4], ab: 60, je: 14 },
] as const;
/** Fenster in Schlangenlinie, damit niemand springt. */
const RAEUME = TEAM.map((t) => t.reihen.flatMap((r, i) => Array.from({ length: SPALTEN }, (_, k) => r * SPALTEN + (i % 2 ? SPALTEN - 1 - k : k))));
const VON = -12, BIS = 180, SCHRITT = 160, JE_SCHRITT = 1.9, uhr = (m: number) => { const x = Math.max(0, Math.min(m, 180)); return `${String(5 + Math.floor(x / 60)).padStart(2, "0")}:${String(Math.floor(x % 60)).padStart(2, "0")}`; };
const EREIGNIS = [...TEAM.flatMap((t) => [[t.ab, `${t.wer} startet ${t.im} ${t.ort}.`], [t.ab + t.je * t.reihen.length * SPALTEN, `${t.ort} ist fertig.`]] as [number, string][]), [166, "Alles fertig. Die Berichte sind raus."] as [number, string]].sort((a, b) => a[0] - b[0]);

export default function Morgen() {
  const { ref, visible } = useInView<HTMLDivElement>(0.3), [m, setM] = useState(VON), [ruhig, setRuhig] = useState(false);
  useEffect(() => { if (prefersReducedMotion()) { setRuhig(true); setM(BIS); } }, []);
  useEffect(() => { if (!visible || ruhig) return; const id = window.setTimeout(() => setM((x) => (x >= BIS ? VON : x + JE_SCHRITT)), m >= BIS ? 5200 : m < 0 ? 220 : SCHRITT); return () => clearTimeout(id); }, [visible, ruhig, m]);
  const zustand: string[] = Array(REIHEN * SPALTEN).fill(""), da: Record<number, string> = {};
  TEAM.forEach((t, i) => RAEUME[i].forEach((f, k) => { const a = t.ab + k * t.je; if (m >= a + t.je) zustand[f] = "rein"; else if (m >= a) { zustand[f] = "licht"; da[f] = t.wer; } }));
  const phase = m < 45 ? "nacht" : m < 100 ? "frueh" : m < 150 ? "morgen" : "tag", satz = EREIGNIS.filter(([a]) => a <= Math.max(0, m)).at(-1)?.[1] ?? "";
  return (
    <div ref={ref} className={`${g.buehne} ${s.szene}`} data-hoch data-phase={phase} aria-hidden>
      {["nacht", "frueh", "morgen", "tag"].map((p) => <i key={p} className={s.himmel} data-p={p} />)}
      <i className={s.sterne} /><i className={s.sonne} style={{ "--p": Math.max(0, m) / BIS } as CSSProperties} />
      <i className={s.neben} /><i className={s.neben} />
      <div className={s.uhr}><Ziffern wert={uhr(Math.floor(Math.max(0, m) / 10) * 10)} /><p key={satz}>{satz}</p></div>
      <div className={s.haus}>
        <div className={s.fenster}>{zustand.map((z, i) => <span key={i} data-z={z || undefined} style={{ "--i": i } as CSSProperties}>{da[i] && <b style={gesicht(da[i])} />}</span>)}</div>
        <div className={s.unten}><i /><u /><i /></div>
        {TEAM.map((t) => { const fertig = m >= t.ab + t.je * t.reihen.length * SPALTEN; return <div key={t.ort} className={s.schild} data-da={m >= t.ab || undefined} data-fertig={fertig || undefined} style={{ "--r": t.reihen[0] + (t.reihen.length - 1) / 2 } as CSSProperties}><i style={gesicht(t.wer)} /><span><b>{t.ort}</b><small>{fertig ? `Fertig um ${uhr(t.ab + t.je * t.reihen.length * SPALTEN)}` : `Seit ${uhr(t.ab)}`}</small></span><em><Haken /></em></div>; })}
      </div>
    </div>
  );
}
