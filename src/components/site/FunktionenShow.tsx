"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Funktionen zum Durchtippen: oben die Bereiche, darunter groß die echte App
 * (am Rechner als Mac-, am Handy als Handy-Ansicht). Läuft von selbst weiter,
 * bis man selbst tippt; steht still, sobald es aus dem Bild ist.
 */
const ITEMS = [
  { id: "plan", ton: "kupfer" },
  { id: "zeiten", ton: "blau" },
  { id: "objekte", ton: "gruen" },
  { id: "kontrolle", ton: "violett" },
  { id: "team", ton: "kupfer" },
  { id: "geraete", ton: "sand" },
  { id: "wissen", ton: "blau" },
  { id: "vertraege", ton: "gruen" },
  { id: "rechnungen", ton: "violett" },
  { id: "markt", ton: "kupfer" },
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

  return (
    <section className="fs site-keep">
      <h1>{t("site.fs.h")} <span>{t("site.fs.p")}</span></h1>
      <div ref={bar} className="fs-bar" role="tablist" aria-label={t("site.nav.funktionen")}>
        {ITEMS.map((x, i) => <button key={x.id} type="button" role="tab" aria-selected={i === at} className={i === at && auto ? "is-auto" : ""} onClick={() => { setAuto(false); setAt(i); }}>{t(`site.fs.${x.id}`)}</button>)}
      </div>
      <div ref={box} className={`fs-stage flaeche flaeche-${cur.ton}`}>
        {ITEMS.map((x, i) => (
          <picture key={x.id} className={i === at ? "is-on" : ""} aria-hidden={i !== at}>
            <source media="(max-width: 760px)" srcSet={`/media/funktionen/${x.id}-h.jpg`} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/media/funktionen/${x.id}.jpg`} alt={t(`site.fs.${x.id}.p`)} loading={i < 2 ? "eager" : "lazy"} />
          </picture>
        ))}
      </div>
      <p key={cur.id} className="fs-text"><b>{t(`site.fs.${cur.id}`)}.</b> {t(`site.fs.${cur.id}.p`)}</p>
    </section>
  );
}
