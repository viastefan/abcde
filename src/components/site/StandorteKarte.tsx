"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { CITIES, DOTS, VB_H, VB_W } from "./standorte-data";

/**
 * Standorte in Deutschland (Stefan, 21.12.2026): ruhige Motion-Sektion unter dem
 * Anfrage-Formular. Deutschland als Punkte-Karte (aus echten Länder-Umrissen generiert),
 * Städte mit sanft pulsierenden Punkten, Namen blenden beim Reinscrollen gestaffelt ein.
 * Nur Abdeckung als Fähigkeit dargestellt — keine Kundenzahlen, keine Standorte behauptet.
 * Bewegung nur über CSS, prefers-reduced-motion zeigt alles ruhig und vollständig.
 */
const SEITE: Record<string, "l" | "r"> = {
  Kiel: "r", Hamburg: "l", Bremen: "l", Hannover: "l", Berlin: "l",
  Dortmund: "r", "Köln": "r", Leipzig: "r", Dresden: "l",
  "Frankfurt am Main": "r", "Nürnberg": "r", Stuttgart: "l", "München": "r", Freiburg: "l",
};
/** Auf dem Handy nur die großen Namen zeigen, die Punkte bleiben. */
const NEBEN = new Set(["Kiel", "Bremen", "Dortmund", "Freiburg"]);

export default function StandorteKarte() {
  const { t } = useT();
  const ref = useRef<HTMLElement>(null);
  const [da, setDa] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) { setDa(true); return; }
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setDa(true); io.disconnect(); } },
      { threshold: 0.22 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={ref} className={`orte${da ? " is-da" : ""}`} aria-label={t("site.kontakt.orte.h2")}>
      <div className="orte-text">
        <h2>{t("site.kontakt.orte.h2")}</h2>
        <p>{t("site.kontakt.orte.text")}</p>
      </div>
      <div className="orte-karte" aria-hidden>
        <span className="orte-glow" />
        <svg viewBox={`0 0 ${VB_W} ${VB_H}`} role="presentation" focusable="false">
          {DOTS.map(([x, y], i) => (
            <circle key={i} className="orte-dot" cx={x} cy={y} r={0.62} />
          ))}
        </svg>
        {CITIES.map((c, i) => (
          <span
            key={c.name}
            className={`orte-pin orte-pin--${SEITE[c.name] ?? "r"}${NEBEN.has(c.name) ? " orte-pin--neb" : ""}`}
            style={{ left: `${(c.x / VB_W) * 100}%`, top: `${(c.y / VB_H) * 100}%` }}
          >
            <span className="orte-punkt" style={{ "--d": `${(i % 7) * 0.4}s` } as React.CSSProperties} />
            <span className="orte-name" style={{ "--d2": `${0.15 + i * 0.07}s` } as React.CSSProperties}>{c.name}</span>
          </span>
        ))}
      </div>
    </section>
  );
}
