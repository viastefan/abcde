"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Funktionsabschnitt (Stefan, 16.12.2026): links Überschrift + ein Absatz, rechts die echte App
 * als geführte, klickbare Bewegung. Die App steht fest (kein Scrollen), ein Cursor tippt von
 * Stelle zu Stelle, der passende Screen blendet ein. Jede Tippstelle ist auch selbst anklickbar.
 * Alles in Grau, ohne Farben. Winziger Play/Pause-Knopf, keine Leiste unten.
 * Koordinaten x/y sind Anteile des Screens (780 x 1688).
 */
type Tap = { x: number; y: number; to: number };
const CFG: Record<"admin" | "worker", { screens: string[]; taps: Tap[] }> = {
  admin: {
    screens: ["admin-heute", "kalender", "chat"],
    taps: [{ x: 0.846, y: 0.243, to: 1 }, { x: 0.096, y: 0.045, to: 2 }, { x: 0.14, y: 0.139, to: 0 }],
  },
  worker: {
    screens: ["heute", "pause", "aufgaben", "fortschritt"],
    taps: [{ x: 0.5, y: 0.494, to: 1 }, { x: 0.32, y: 0.69, to: 2 }, { x: 0.096, y: 0.045, to: 3 }, { x: 0.096, y: 0.045, to: 0 }],
  },
};
const YF = 131.16; // Screen-Höhe im Verhältnis zur Fensterhöhe in Prozent

export default function BuehneApp({ k, ids }: { k: "admin" | "worker"; ids: string[]; phones?: [string, string] }) {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);
  const cfg = CFG[k];
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<"ruhe" | "geht" | "tippt">("ruhe");
  const [sicht, setSicht] = useState(false);
  const [play, setPlay] = useState(true);
  const [ruhig, setRuhig] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setRuhig(typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (typeof IntersectionObserver === "undefined") { el.classList.add("is-in"); setSicht(true); return; }
    const io = new IntersectionObserver((e) => {
      const v = e.some((x) => x.isIntersecting);
      setSicht(v);
      if (v) el.classList.add("is-in");
    }, { threshold: 0.18 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Führung: Cursor läuft zur Tippstelle, tippt, nächster Screen.
  useEffect(() => {
    if (!play || !sicht || ruhig) return;
    setPhase("ruhe");
    const a = setTimeout(() => setPhase("geht"), 900);
    const b = setTimeout(() => setPhase("tippt"), 2300);
    const c = setTimeout(() => { setPhase("ruhe"); setIdx(cfg.taps[idx].to); }, 2750);
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c); };
  }, [idx, play, sicht, ruhig, cfg]);

  const klick = useCallback((to: number) => { setPhase("ruhe"); setIdx(to); }, []);

  const tap = cfg.taps[idx];
  const am = phase === "geht" || phase === "tippt";
  const cx = am ? tap.x * 100 : 50;
  const cy = am ? tap.y * YF : 112;

  return (
    <section ref={box} className={`bz bz-${k}`} aria-label={`${t(`site.szenen.${k}.h2a`)} ${t(`site.szenen.${k}.h2b`)}`}>
      <h2 className="bz-h">
        {t(`site.szenen.${k}.h2a`)}
        <span>{t(`site.szenen.${k}.h2b`)}</span>
      </h2>
      <div className="bz-grid">
        <div className="bz-text">
          <p className="bz-big">{ids.map((id) => t(`site.szene.${id}`)).join(" ")}</p>
        </div>
        <div className="bz-ui" aria-hidden>
          <div className="bz-win">
            {cfg.screens.map((s, i) => (
              <img key={s} className={`bz-sc${i === idx ? " on" : ""}`} src={`/screens/${s}.png`} alt="" draggable={false} />
            ))}
            {cfg.taps.map((p, i) => i === idx && (
              <button key={`${idx}-hot`} type="button" tabIndex={-1} className={`bz-hot${play ? "" : " still"}`} style={{ left: `${p.x * 100}%`, top: `${p.y * YF}%` }} onClick={() => klick(p.to)} />
            ))}
            <span className={`bz-cur ${am ? "on" : ""} ${phase === "tippt" ? "tap" : ""}`} style={{ left: `${cx}%`, top: `${cy}%` }}>
              <svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 3l14 8-6.2 1.6L9.6 19z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
              <i />
            </span>
            <button type="button" tabIndex={-1} className="bz-pp" onClick={() => setPlay((v) => !v)} aria-label={play ? "Pause" : "Play"}>
              {play
                ? <svg viewBox="0 0 10 10" width="8" height="8"><path d="M2 1h2v8H2zM6 1h2v8H6z" fill="currentColor" /></svg>
                : <svg viewBox="0 0 10 10" width="8" height="8"><path d="M2 1l7 4-7 4z" fill="currentColor" /></svg>}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
