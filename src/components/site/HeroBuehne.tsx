"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useInView } from "./useInView";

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
] as const;

export default function HeroBuehne() {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLElement>(0.2);
  const vid = useRef<HTMLVideoElement>(null);
  const [i, setI] = useState(0);
  const [hand, setHand] = useState(false);

  // Film läuft nur, wenn sein Reiter aktiv und die Bühne zu sehen ist.
  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    if (i === 0 && visible) { v.currentTime = 0; v.play().catch(() => {}); }
    else v.pause();
  }, [i, visible]);

  // Standbilder wechseln nach 5 s weiter, solange niemand selbst gewählt hat.
  useEffect(() => {
    if (!visible || hand || i === 0) return;
    const id = window.setTimeout(() => setI((n) => (n + 1) % TABS.length), 5000);
    return () => window.clearTimeout(id);
  }, [i, visible, hand]);

  return (
    <section ref={ref} className="hbn" aria-label={t("site.hb.aria")}>
      <div className="hbn-tabs" role="tablist">
        {TABS.map((x, n) => (
          <button key={x.k} type="button" role="tab" aria-selected={n === i} className={n === i ? "is-on" : ""} onClick={() => { setHand(true); setI(n); }}>
            {t(`site.hb.${x.k}`)}
            {n === i && !hand && visible && <i key={i} className="hbn-lauf" style={{ animationDuration: n === 0 ? "10.7s" : "5s" }} aria-hidden />}
          </button>
        ))}
      </div>
      <div className="hbn-stage">
        <i className="hbn-bg mu mu-himmel is-on" aria-hidden />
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
