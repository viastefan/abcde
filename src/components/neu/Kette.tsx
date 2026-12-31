"use client";

import { useEffect, useState } from "react";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import { Haken } from "./Szenen";
import g from "./seite.module.css";
import s from "./sicher.module.css";

/**
 * Die Prüfkette zum Ausprobieren (Stefan, 31.12.2026): fünf Einträge einer Beispiel-Schicht, jede Prüfsumme wird im Browser wirklich gerechnet (SHA-256 über die Summe davor und den Eintrag).
 * Ein Tipp auf einen Eintrag verschiebt seine Uhrzeit: ab dort stimmen alle Summen nicht mehr. Ohne Zutun führt die Szene das einmal selbst vor.
 */
const ZEILEN: [string, string][] = [["06:02", "Schicht gestartet"], ["09:30", "Pause"], ["09:45", "Weiter"], ["11:48", "Foto Empfang"], ["14:02", "Schicht beendet"]];
const spaeter = (z: string) => { const [h, m] = z.split(":").map(Number), x = h * 60 + m + 30; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
async function summe(text: string) {
  try { return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, "0")).join(""); }
  catch { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(16).padStart(8, "0").repeat(8); }
}

export default function Kette() {
  const { ref, visible } = useInView<HTMLDivElement>(0.4);
  const [um, setUm] = useState<number | null>(null), [hand, setHand] = useState(false), [h, setH] = useState<string[]>([]);
  useEffect(() => {
    let weg = false;
    (async () => { const l: string[] = []; for (let i = 0; i < ZEILEN.length; i++) l.push(await summe(`${l[i - 1] ?? "Start"}|${i === um ? spaeter(ZEILEN[i][0]) : ZEILEN[i][0]}|${ZEILEN[i][1]}`)); if (!weg) setH(l); })();
    return () => { weg = true; };
  }, [um]);
  useEffect(() => {
    if (!visible || hand || prefersReducedMotion()) return;
    const w = setTimeout(() => setUm((v) => (v === null ? 3 : null)), um === null ? 2600 : 4200);
    return () => clearTimeout(w);
  }, [visible, hand, um]);
  const zu = (i: number | null) => { setHand(true); setUm(i); };
  return (
    <div ref={ref} className={`${g.buehne} ${s.ketteB}`}>
      <p className={s.wort} data-bruch={um !== null || undefined} aria-hidden><span>Lückenlos.</span><span>Gerissen.</span></p>
      <div className={s.kette}>
        {ZEILEN.map(([z, w], i) => (
          <button key={z} type="button" onClick={() => zu(um === i ? null : i)} data-bruch={(um !== null && i >= um) || undefined} aria-label={`${z} ${w}: Uhrzeit ändern`}>
            <b>{um === i ? spaeter(z) : z}</b><span>{w}</span>
            <small><i>davor</i><code>{i ? h[i - 1]?.slice(0, 6) ?? "······" : "Start"}</code></small>
            <small><i>Prüfsumme</i><code>{h[i]?.slice(0, 6) ?? "······"}</code></small>
          </button>
        ))}
      </div>
      <p className={s.stand} data-bruch={um !== null || undefined} role="status">
        {um === null ? <><i><Haken /></i>Kette geprüft, lückenlos. <span>Tipp auf einen Eintrag und ändere seine Uhrzeit.</span></> : <><i>!</i>Kette gerissen bei {ZEILEN[um][0]}. <button type="button" onClick={() => zu(null)}>Zurücksetzen</button></>}
      </p>
    </div>
  );
}
