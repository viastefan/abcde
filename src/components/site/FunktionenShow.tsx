"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Funktionen zum Durchtippen: oben die Bereiche, darunter groß die echte App
 * (am Rechner als Mac-, am Handy als Handy-Ansicht). Läuft von selbst weiter,
 * bis man selbst tippt; steht still, sobald es aus dem Bild ist.
 */
const ITEMS = [
  { id: "plan" },
  { id: "zeiten" },
  { id: "objekte" },
  { id: "kontrolle" },
  { id: "team" },
  { id: "geraete" },
  { id: "wissen" },
  { id: "vertraege" },
  { id: "rechnungen" },
  { id: "markt" },
] as const;

export default function FunktionenShow() {
  const { t } = useT();
  const [at, setAt] = useState(0);
  const [auto, setAuto] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const cur = ITEMS[at];

  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let seen = false;
    const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting), { threshold: 0.35 });
    if (box.current) io.observe(box.current);
    const timer = setInterval(() => seen && setAt((i) => (i + 1) % ITEMS.length), 5200);
    return () => { io.disconnect(); clearInterval(timer); };
  }, [auto]);
  // Die gewählte Kapsel in die Reihe holen, ohne die Seite zu bewegen.
  useEffect(() => {
    const row = bar.current, b = row?.children[at] as HTMLElement | undefined;
    if (row && b) row.scrollTo({ left: b.offsetLeft - row.clientWidth / 2 + b.clientWidth / 2, behavior: "smooth" });
  }, [at]);

  // Wischen auf der Bühne wechselt die Funktion (Handy). Senkrechtes Wischen bleibt Scrollen.
  const tipp = useRef<{ x: number; y: number } | null>(null);
  const geh = (d: number) => { setAuto(false); setAt((i) => (i + d + ITEMS.length) % ITEMS.length); };

  return (
    <section className="fs site-keep">
      <h1>{(() => { const h = t("site.fs.h"); const i = h.lastIndexOf(" "); return i < 0 ? h : <>{h.slice(0, i)} <span className="fs-appwort">{/* eslint-disable-next-line @next/next/no-img-element */}<img className="fs-appicon" src="/icons/fav-app-192.png" alt="" draggable={false} />{h.slice(i + 1)}</span></>; })()} <span>{t("site.fs.p")}</span></h1>
      <div ref={bar} className="fs-bar" role="tablist" aria-label={t("site.nav.funktionen")}>
        {ITEMS.map((x, i) => <button key={x.id} type="button" role="tab" aria-selected={i === at} className={i === at && auto ? "is-auto" : ""} onClick={() => { setAuto(false); setAt(i); }}>{t(`site.fs.${x.id}`)}</button>)}
      </div>
      <div ref={box} className="fs-stage flaeche"
        onTouchStart={(e) => { const p = e.touches[0]; tipp.current = { x: p.clientX, y: p.clientY }; }}
        onTouchEnd={(e) => { const a = tipp.current, p = e.changedTouches[0]; tipp.current = null; if (!a) return; const dx = p.clientX - a.x, dy = p.clientY - a.y; if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) geh(dx < 0 ? 1 : -1); }}>
        {ITEMS.map((x, i) => (
          <picture key={x.id} className={i === at ? "is-on" : ""} aria-hidden={i !== at}>
            <source media="(max-width: 760px)" srcSet={`/media/funktionen/${x.id}-h.jpg?v=6`} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/media/funktionen/${x.id}.jpg?v=6`} alt={t(`site.fs.${x.id}.p`)} loading={i < 2 ? "eager" : "lazy"} />
          </picture>
        ))}
      </div>
      <div className="fs-seg" aria-hidden>
        {ITEMS.map((x, i) => <i key={x.id} className={i === at ? (auto ? "is-on is-auto" : "is-on") : i < at ? "is-war" : ""} onClick={() => { setAuto(false); setAt(i); }} />)}
      </div>
      <p key={cur.id} className="fs-text"><b>{t(`site.fs.${cur.id}`)}.</b> {t(`site.fs.${cur.id}.p`)}</p>
    </section>
  );
}
