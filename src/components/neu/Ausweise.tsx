"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import Logo from "@/components/Logo";
import s from "./ausweise.module.css";

export type Mensch = { vor: string; nach: string; rolle: string; dazu: string; bild: string; lage?: string };

/**
 * Das Team als kleine Ausweise am Band, jeder für sich (Stefan, 31.12.2026: „viel kleiner und einzeln, nebeneinander").
 * Sie hängen am oberen Rand des Abschnitts und pendeln: ein Stoß beim Hereinkommen, etwas Schwung vom Scrollen, mehr unter Maus oder Finger. Steht alles still, läuft auch keine Schleife.
 */
export default function Ausweise({ leute }: { leute: Mensch[] }) {
  const huelle = useRef<HTMLUListElement>(null);
  const stoss = useRef<(i: number, kraft: number) => void>(() => {});

  useEffect(() => {
    const h = huelle.current;
    if (!h || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const teile = [...h.children] as HTMLElement[];
    const winkel = teile.map(() => 0), tempo = teile.map(() => 0);
    let rahmen = 0, zeit = 0, sicht = false, oben = window.scrollY, platz = 2;
    const lauf = (jetzt: number) => {
      const dt = Math.min(0.032, (jetzt - zeit) / 1000 || 0.016);
      zeit = jetzt;
      let ruhe = true;
      teile.forEach((el, i) => {
        // gedämpftes Pendel; die zwei schwingen verschieden schnell, damit sie nie im Gleichschritt gehen
        tempo[i] += (-(i ? 17 : 21) * winkel[i] - 1.15 * tempo[i]) * dt;
        winkel[i] = Math.max(-11, Math.min(11, winkel[i] + tempo[i] * dt));
        el.style.setProperty("--w", `${winkel[i].toFixed(3)}deg`);
        if (Math.abs(winkel[i]) > 0.03 || Math.abs(tempo[i]) > 0.06) ruhe = false;
      });
      // Kommen sie sich zu nah, stoßen sie weich aneinander und tauschen den Schwung, statt sich zu überdecken.
      const eng = winkel[1] - winkel[0] - platz;
      if (eng > 0) { winkel[0] += eng / 2; winkel[1] -= eng / 2; if (tempo[1] > tempo[0]) { const v = tempo[0]; tempo[0] = tempo[1] * 0.6; tempo[1] = v * 0.6; } }
      rahmen = ruhe || !sicht ? 0 : requestAnimationFrame(lauf);
    };
    const an = () => { if (!rahmen && sicht) { zeit = performance.now(); rahmen = requestAnimationFrame(lauf); } };
    stoss.current = (i, kraft) => { tempo[i] = Math.max(-44, Math.min(44, tempo[i] + kraft)); an(); };
    const blick = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !sicht) { sicht = true; platz = (Math.atan((teile[1].offsetLeft - teile[0].offsetLeft - teile[0].offsetWidth - 5) / (teile[0].offsetHeight + 40)) * 180) / Math.PI; oben = window.scrollY; tempo.forEach((_, i) => { tempo[i] += i ? -19 : 24; }); an(); }
      else if (!e.isIntersecting) sicht = false;
    }, { threshold: 0.25 });
    blick.observe(h);
    const rollen = () => {
      if (!sicht) return;
      const d = Math.max(-60, Math.min(60, window.scrollY - oben));
      oben = window.scrollY;
      tempo.forEach((_, i) => { tempo[i] = Math.max(-30, Math.min(30, tempo[i] + d * (i ? -0.045 : 0.055))); });
      an();
    };
    window.addEventListener("scroll", rollen, { passive: true });
    return () => { blick.disconnect(); window.removeEventListener("scroll", rollen); cancelAnimationFrame(rahmen); };
  }, []);

  const streifen = (i: number) => (e: PointerEvent) => { if (e.pointerType === "mouse") stoss.current(i, e.movementX * 0.55); };
  const tippen = (i: number) => (e: PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); stoss.current(i, e.clientX < r.left + r.width / 2 ? -26 : 26); };

  return (
    <ul ref={huelle} className={s.leute}>
      {leute.map((m, i) => (
        <li key={m.vor} onPointerMove={streifen(i)} onPointerDown={tippen(i)}>
          <i className={s.band} aria-hidden /><i className={s.ring} aria-hidden />
          <article className={s.ausweis}>
            <span className={s.kopf} aria-hidden><Logo size={13} /></span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.bild} alt={`${m.vor} ${m.nach}`} width={176} height={188} loading="lazy" style={{ objectPosition: m.lage }} draggable={false} />
            <h3>{m.vor}<br />{m.nach}</h3>
            <p>{m.rolle}<br />{m.dazu}</p>
          </article>
        </li>
      ))}
    </ul>
  );
}
