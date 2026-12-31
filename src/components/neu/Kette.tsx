"use client";

import { useEffect, useState } from "react";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import { Haken } from "./Szenen";
import g from "./seite.module.css";
import s from "./sicher.module.css";

/**
 * Die Prüfkette zum Ausprobieren (Stefan, 31.12.2026): fünf Einträge einer Beispiel-Schicht (nur solche, die die App wirklich in die Kette schreibt), jede Prüfsumme wird im Browser wirklich gerechnet (SHA-256 über die Summe davor und den Eintrag).
 * Ein Tipp auf einen Eintrag verschiebt seine Uhrzeit: ab dort stimmen alle Summen nicht mehr. Ohne Zutun führt die Szene das einmal selbst vor.
 */
export type KetteText = { ganz: string; bruch: string; eintraege: string[]; davor: string; summe: string; aendern: string; ok: string; tipp: string; bei: string; zurueck: string };
const ZEITEN = ["06:02", "11:48", "14:02", "14:03", "16:40"];
const spaeter = (z: string) => { const [h, m] = z.split(":").map(Number), x = h * 60 + m + 30; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
async function summe(text: string) {
  try { return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, "0")).join(""); }
  catch { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(16).padStart(8, "0").repeat(8); }
}

export default function Kette({ x }: { x: KetteText }) {
  const { ref, visible } = useInView<HTMLDivElement>(0.4);
  const [um, setUm] = useState<number | null>(null), [hand, setHand] = useState(false), [h, setH] = useState<string[]>([]);
  useEffect(() => {
    let weg = false;
    (async () => { const l: string[] = []; for (let i = 0; i < ZEITEN.length; i++) l.push(await summe(`${l[i - 1] ?? "Start"}|${i === um ? spaeter(ZEITEN[i]) : ZEITEN[i]}|${x.eintraege[i]}`)); if (!weg) setH(l); })();
    return () => { weg = true; };
  }, [um, x]);
  useEffect(() => {
    if (!visible || hand || prefersReducedMotion()) return;
    const w = setTimeout(() => setUm((v) => (v === null ? 2 : null)), um === null ? 2600 : 4200);
    return () => clearTimeout(w);
  }, [visible, hand, um]);
  const zu = (i: number | null) => { setHand(true); setUm(i); };
  return (
    <div ref={ref} className={`${g.buehne} ${s.ketteB}`}>
      <p className={s.wort} data-bruch={um !== null || undefined} aria-hidden><span>{x.ganz}</span><span>{x.bruch}</span></p>
      <div className={s.kette}>
        {ZEITEN.map((z, i) => (
          <button key={z} type="button" onClick={() => zu(um === i ? null : i)} data-bruch={(um !== null && i >= um) || undefined} aria-label={`${z} ${x.eintraege[i]}: ${x.aendern}`}>
            <b>{um === i ? spaeter(z) : z}</b><span>{x.eintraege[i]}</span>
            <small><i>{x.davor}</i><code>{i ? h[i - 1]?.slice(0, 6) ?? "······" : "Start"}</code></small>
            <small><i>{x.summe}</i><code>{h[i]?.slice(0, 6) ?? "······"}</code></small>
          </button>
        ))}
      </div>
      <p className={s.stand} data-bruch={um !== null || undefined} role="status">
        {um === null ? <><i><Haken /></i>{x.ok} <span>{x.tipp}</span></> : <><i>!</i>{x.bei} {ZEITEN[um]}. <button type="button" onClick={() => zu(null)}>{x.zurueck}</button></>}
      </p>
    </div>
  );
}
