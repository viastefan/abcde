"use client";

import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Funktionsabschnitt (Stefan, 16.12.2026): links oben die Überschrift, darunter die Erklärung,
 * rechts die echten App-Screens. Kein Scroll-Pinning, nur ein sanftes Einblenden.
 */
export default function BuehneApp({ k, ids, phones }: { k: "admin" | "worker"; ids: string[]; phones: [string, string] }) {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { el.classList.add("is-in"); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { el.classList.add("is-in"); io.disconnect(); } }, { threshold: 0.18 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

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
            <img className="bz-shot bz-shot-a" src={`/screens/${phones[0]}.png`} alt="" loading="lazy" draggable={false} />
            <img className="bz-shot bz-shot-b" src={`/screens/${phones[1]}.png`} alt="" loading="lazy" draggable={false} />
            <span className="bz-bar"><i /></span>
          </div>
        </div>
      </div>
    </section>
  );
}
