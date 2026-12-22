"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useInView } from "./useInView";
import Iphone from "./Iphone";

/**
 * Bühne unter dem Hero (Stefan, 21.12.2026): oben Reiter, darunter ein echtes Foto als Fläche und
 * davor das App-Fenster. Der erste Reiter spielt die echte App als Film, die anderen zeigen
 * echte App-Ansichten. Die Reiter wechseln von selbst, ein Klick wählt direkt.
 */
const B = "/media/buehne/";
const TABS = [
  { k: "schicht", video: true },
  { k: "plan", img: `${B}plan.webp?v=3` },
  { k: "team", img: `${B}team.webp?v=3` },
  { k: "objekte", img: `${B}objekte.webp?v=3` },
]as const;
// Handy-Ansicht je Reiter (Stefan, 22.12.2026): am iPhone zeigt die Bühne die App am Handy, per Umschalter beides.
const H = "/media/handy/";
const HANDY = [`${H}heute.webp?v=3`, `${H}plan.webp?v=3`, `${H}team.webp?v=3`, `${H}objekte.webp?v=3`];

export default function HeroBuehne() {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLElement>(0.2);
  const vid = useRef<HTMLVideoElement>(null);
  const [i, setI] = useState(0);
  const [hand, setHand] = useState(false);
  const [tel, setTel] = useState(false);
  useEffect(() => { if (window.matchMedia("(max-width: 860px)").matches) setTel(true); }, []);

  // Film läuft nur, wenn sein Reiter aktiv und die Bühne zu sehen ist.
  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    if (i === 0 && visible && !tel) { v.currentTime = 0; v.play().catch(() => {}); }
    else v.pause();
  }, [i, visible, tel]);

  // Standbilder wechseln nach 5 s weiter, solange niemand selbst gewählt hat.
  useEffect(() => {
    if (!visible || hand || (i === 0 && !tel)) return;
    const id = window.setTimeout(() => setI((n) => (n + 1) % TABS.length), 5000);
    return () => window.clearTimeout(id);
  }, [i, visible, hand, tel]);

  return (
    <section ref={ref} className="hbn" aria-label={t("site.hb.aria")}>
      <div className="hbn-tabs" role="tablist">
        {TABS.map((x, n) => (
          <button key={x.k} type="button" role="tab" aria-selected={n === i} className={n === i ? "is-on" : ""} onClick={() => { setHand(true); setI(n); }}>
            {t(`site.hb.${x.k}`)}
            {n === i && !hand && visible && <i key={i} className="hbn-lauf" style={{ animationDuration: n === 0 && !tel ? "10.7s" : "5s" }} aria-hidden />}
          </button>
        ))}
      </div>
      <div className="hbn-ger" role="group" aria-label={t("site.hb.geraet")}>
        <button type="button" className={tel ? "" : "is-on"} aria-pressed={!tel} aria-label={t("site.hb.desktop")} title={t("site.hb.desktop")} onClick={() => setTel(false)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>
        </button>
        <button type="button" className={tel ? "is-on" : ""} aria-pressed={tel} aria-label={t("site.hb.handy")} title={t("site.hb.handy")} onClick={() => setTel(true)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>
        </button>
      </div>
      <div className={`hbn-stage ${tel ? "is-tel" : ""}`}>
        <i className="hbn-bg mu mu-himmel is-on" aria-hidden />
        {tel && (
          <div className="hbn-tel">
            {HANDY.map((src, n) => <Iphone key={src} src={src} className={n === i ? "is-on" : ""} />)}
          </div>
        )}
        <div className="hbn-win">
          <video
            ref={vid}
            className={i === 0 ? "is-on" : ""}
            muted
            playsInline
            preload="metadata"
            poster={`${B}schicht-poster.webp?v=3`}
            onEnded={() => { if (!hand) setI(1); else vid.current?.play().catch(() => {}); }}
            aria-label={t("site.hb.schicht")}
          >
            <source src={`${B}schicht-m.mp4?v=3`} type="video/mp4" media="(max-width: 860px)" />
            <source src={`${B}schicht.mp4?v=3`} type="video/mp4" />
          </video>
          {TABS.map((x, n) => ("img" in x ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={x.k} className={n === i ? "is-on" : ""} src={x.img} alt={t(`site.hb.${x.k}`)} loading="lazy" draggable={false} />
          ) : null))}
        </div>
      </div>
    </section>
  );
}
