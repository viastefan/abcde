"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import AppSzene from "./AppSzene";

/**
 * Scroll-Bühne (Stefan, 16.12.2026): mittig die Überschrift, darunter die App.
 * Beim Scrollen fährt die App aus der Tiefe hoch und richtet sich auf, danach
 * wechselt sie von Szene zu Szene. Nur Überschrift, App und eine kurze Bildunterschrift.
 */
export default function BuehneApp({ k, ids, phones }: { k: "admin" | "worker"; ids: string[]; phones: [string, string] }) {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);
  const [aktiv, setAktiv] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const tick = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const weg = el.offsetHeight - window.innerHeight;
      if (weg <= 0) return;
      // 0 beim Eintritt in den Abschnitt, 1 am Ende. Die Vorlaufzeit startet, sobald er ins Bild kommt.
      const p = Math.min(1, Math.max(0, (-r.top + window.innerHeight * 0.55) / (weg + window.innerHeight * 0.55)));
      const intro = reduce ? 1 : Math.min(1, p / 0.28);
      el.style.setProperty("--i", intro.toFixed(3));
      const rest = Math.min(0.9999, Math.max(0, (p - 0.3) / 0.7));
      setAktiv(Math.floor(rest * ids.length));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
  }, [ids.length]);

  return (
    <section ref={box} className={`bu bu-${k}`} style={{ ["--i" as string]: 0 }} aria-label={`${t(`site.szenen.${k}.h2a`)} ${t(`site.szenen.${k}.h2b`)}`}>
      <div className="bu-stick">
        <h2 className="bu-h">
          {t(`site.szenen.${k}.h2a`)}
          <span>{t(`site.szenen.${k}.h2b`)}</span>
        </h2>
        <div className="bu-deck">
          <div className="bu-ph bu-ph-l" aria-hidden><img src={`/screens/${phones[0]}.png`} alt="" loading="lazy" draggable={false} /></div>
          <div className="bu-app">
            <div className="bu-win">
              <div className="bu-bar" aria-hidden><i /><i /><i /><span>Schifta</span></div>
              <div className="bu-canvas"><AppSzene id={ids[aktiv]} /></div>
            </div>
          </div>
          <div className="bu-ph bu-ph-r" aria-hidden><img src={`/screens/${phones[1]}.png`} alt="" loading="lazy" draggable={false} /></div>
        </div>
        <div className="bu-cap" aria-hidden>
          <span key={ids[aktiv]}>{t(`site.szene.${ids[aktiv]}`)}</span>
          <div className="bu-dots">{ids.map((x, i) => <b key={x} className={i === aktiv ? "is-on" : ""} />)}</div>
        </div>
      </div>
    </section>
  );
}
