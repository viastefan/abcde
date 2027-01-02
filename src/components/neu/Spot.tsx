"use client";

import { useEffect, useRef } from "react";
import { nahe } from "@/lib/nahe";
import type { SpotName } from "./spots/spiel";
import s from "./spots/spots.module.css";

/** Standbild je Spot: bei „weniger Bewegung" und für die unscharfen Bilder der zugeklappten Streifen (scripts sind in UEBERGABE.md beschrieben). */
export const STAND: Record<SpotName, number> = { nello: 11.6, schicht: 5.4, protokoll: 3.2, lohn: 5.8, standort: 6.4, wechsel: 8.8, handy: 3.4, preise: 9 };

/**
 * Ein 15-Sekunden-Spot, der ein aufgeklapptes Feld ganz ausfüllt (NeuStreifen.tsx). Läuft live im Browser statt als Video: auf jedem Bildschirm scharf, in jeder Sprache, ohne Datei zum Laden.
 * Er wird erst gebaut, wenn das Feld offen und zu sehen ist, beginnt dann von vorn, hält an, sobald es aus dem Bild ist, und räumt sich weg, wenn es zugeht.
 */
export default function Spot({ name, lang }: { name: SpotName; lang: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!, feld = el.closest<HTMLElement>("[data-feld]")!, knopf = feld.querySelector("input")!, reihe = feld.parentElement!, ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let spiel: { setzen(t: number): void; masse(): void; weg(): void } | null = null, uhr = 0, vorher = 0, t = 0, da = false, raus = 0, lebt = true, holt = false;
    const halt = () => { cancelAnimationFrame(uhr); uhr = 0; };
    const lauf = (jetzt: number) => { uhr = requestAnimationFrame(lauf); const d = Math.max(0, Math.min((jetzt - vorher) / 1000, 0.1)); vorher = jetzt; if (document.hidden) return; const fest = el.dataset.zeit; t = fest ? +fest : t + d; /* data-zeit hält den Film an einer Stelle an: so lässt er sich Bild für Bild prüfen und ausgeben */ spiel?.setzen(t); };
    const stand = async () => {
      window.clearTimeout(raus);
      if (!da || !knopf.checked) { halt(); if (!knopf.checked && spiel) raus = window.setTimeout(() => { spiel?.weg(); spiel = null; delete el.dataset.da; }, 900); return; }
      if (!spiel) {
        if (holt) return;
        holt = true; const { aufstellen } = await import("./spots/spiel"); holt = false;
        if (!lebt || !da || !knopf.checked) return;
        t = ruhig ? STAND[name] : 0; const neu = aufstellen(el, name, lang); spiel = neu;
        await Promise.race([Promise.all([...el.querySelectorAll("img")].map((b) => b.decode().catch(() => 0))), new Promise((r) => window.setTimeout(r, 1500))]);
        if (!lebt || spiel !== neu) return;
        neu.setzen(t); el.dataset.da = "";
      }
      if (!ruhig && !uhr && el.dataset.da !== undefined && knopf.checked && da) { vorher = performance.now(); uhr = requestAnimationFrame(lauf); }
    };
    const blick = nahe(el, (x) => { da = x; void stand(); }, "80px"), groesse = new ResizeObserver(() => spiel?.masse()); groesse.observe(el);
    const wechsel = () => void stand(); reihe.addEventListener("streifen", wechsel);
    return () => { lebt = false; halt(); window.clearTimeout(raus); blick(); groesse.disconnect(); reihe.removeEventListener("streifen", wechsel); spiel?.weg(); spiel = null; delete el.dataset.da; };
  }, [name, lang]);
  return <div ref={ref} className={s.spot} aria-hidden />;
}
