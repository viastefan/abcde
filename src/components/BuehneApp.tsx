"use client";

import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Funktionsabschnitt (Stefan, 16.12.2026): links oben die Überschrift, darunter die Erklärung,
 * rechts die echten App-Screens. Kein Scroll-Pinning, nur ein sanftes Einblenden.
 */
function Fett({ s }: { s: string }) {
  return <>{s.split("**").map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : <span key={i}>{x}</span>))}</>;
}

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
      <div className="bz-text">
        <h2 className="bz-h">
          {t(`site.szenen.${k}.h2a`)}
          <span>{t(`site.szenen.${k}.h2b`)}</span>
        </h2>
        <ul className="bz-list">
          {ids.map((id) => (
            <li key={id}>
              <b>{t(`site.szene.${id}`)}</b>
              <p><Fett s={t(`site.szene.${id}.p`)} /></p>
            </li>
          ))}
        </ul>
      </div>
      <div className="bz-ui" aria-hidden>
        <div className="bz-ph bz-ph-a"><img src={`/screens/${phones[0]}.png`} alt="" loading="lazy" draggable={false} /></div>
        <div className="bz-ph bz-ph-b"><img src={`/screens/${phones[1]}.png`} alt="" loading="lazy" draggable={false} /></div>
      </div>
    </section>
  );
}
