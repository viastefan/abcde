"use client";

import { useEffect, useState } from "react";
import BrandLogo, { BRAND_NAME } from "@/components/BrandLogo";
import { SFlach } from "@/components/Logo";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import { Haken, Kopfbild } from "./Szenen";
import g from "./seite.module.css";
import s from "./buehnen.module.css";

/** Konnektoren (Stefan, 31.12.2026): links ein Satz in der eigenen KI, dazwischen das Werkzeug, rechts landet das Ergebnis in Stundello. Vier Programme im Wechsel, Namen und Orte sind Beispiele. Beide Fenster stehen auf dem unteren Rand der Bühne. */
const FOLGE = [
  { id: "claude", ton: "#d97757", satz: "Lena morgen von 8 bis 12 in die Praxis Dr. Sommer.", werk: "stundello_schedule_create", ort: "Plan", kopf: "p07", h: "Lena Beispiel", p: "Praxis Dr. Sommer", z: "08–12" },
  { id: "openai", ton: "#141414", satz: "Leg für die Kita an: Glastür innen putzen, bis Freitag.", werk: "stundello_task_create", ort: "Aufgaben", kopf: "p20", h: "Glastür innen putzen", p: "Kita Sonnenhof", z: "Fr" },
  { id: "gemini", ton: "#7d6bd6", satz: "Sag dem Team: Am Montag starten wir eine Stunde später.", werk: "stundello_announcement_create", ort: "Ansagen", kopf: "p04", h: "Am Montag eine Stunde später", p: "An das ganze Team", z: "jetzt" },
  { id: "meta", ton: "#0866ff", satz: "Mach mir den Bericht für das Büro am Stadtpark fertig.", werk: "stundello_report_create", ort: "Berichte", kopf: "p11", h: "Bericht Dezember", p: "Büro am Stadtpark", z: "PDF" },
] as const;

export default function Verbindung() {
  const { ref, visible } = useInView<HTMLDivElement>(0.3);
  const [n, setN] = useState(0), [k, setK] = useState(0);
  const x = FOLGE[n], worte = x.satz.split(" "), stufe = Math.max(0, k - worte.length); // 1 Werkzeug, 2 angekommen
  useEffect(() => {
    if (prefersReducedMotion()) { setK(99); return; }
    if (!visible) return;
    const w = setTimeout(() => { if (stufe > 2) { setK(0); setN((v) => (v + 1) % FOLGE.length); } else setK((v) => v + 1); }, k === 0 ? 700 : k < worte.length ? 105 : stufe === 2 ? 3000 : 900);
    return () => clearTimeout(w);
  }, [visible, k, n, stufe, worte.length]);
  return (
    <div ref={ref} className={`${g.buehne} ${s.verbB}`} aria-hidden data-stufe={Math.min(2, stufe)}>
      <div className={`${s.fenster} ${s.ki}`}>
        <header>{FOLGE.map((f, i) => <i key={f.id} data-an={i === n || undefined} style={{ color: f.ton }}><BrandLogo id={f.id} size={22} /></i>)}<b>{BRAND_NAME[x.id]}</b></header>
        <p>{worte.map((w, i) => <span key={`${n}${i}`} data-da={i < k || undefined}>{w}</span>)}</p>
        <footer data-da={stufe > 0 || undefined}><SFlach /><code>{x.werk}</code><em data-da={stufe > 1 || undefined}><Haken /></em></footer>
      </div>
      <i className={s.strahl} data-an={stufe > 0 || undefined}><u /></i>
      <div className={`${s.fenster} ${s.ziel}`}>
        <header><SFlach /><b>Stundello</b><small>{x.ort}</small></header>
        <div key={n} className={s.neu} data-da={stufe > 1 || undefined}><Kopfbild n={x.kopf} /><span><b>{x.h}</b><small>{x.p}</small></span><time>{x.z}</time></div>
        {[0, 1, 2, 3].map((i) => <div key={i} className={s.alt}><i /><span><u /><u /></span></div>)}
      </div>
    </div>
  );
}
