"use client";

import { DACH_AT, DACH_CH, DACH_DE, DACH_H, DACH_ORTE, DACH_W } from "@/lib/dachMap";
import { useT } from "@/lib/i18n/client";

/**
 * Animierte Einzugsgebiet-Karte: Umrisse von Deutschland, Österreich und der
 * Schweiz, die sich nacheinander einblenden, dazu pulsierende Orte (nur zur
 * Orientierung, keine Kunden). Rein SVG + CSS, keine Kartenkacheln.
 */
export default function DachKarte({ mini = false, labels = true }: { mini?: boolean; labels?: boolean }) {
  const { t } = useT();
  return (
    <svg className={`dk ${mini ? "is-mini" : ""}`} viewBox={`0 0 ${DACH_W} ${DACH_H}`} role="img" aria-label={t("site.gebiet.h")}>
      <g className="dk-land">
        <path className="dk-c dk-de" d={DACH_DE} />
        <path className="dk-c dk-at" d={DACH_AT} />
        <path className="dk-c dk-ch" d={DACH_CH} />
      </g>
      <g className="dk-orte">
        {DACH_ORTE.map((o, i) => (
          <g key={o.n} transform={`translate(${o.x} ${o.y})`}>
            <g className="dk-o" style={{ ["--i" as string]: i }}>
              <circle className="dk-ring" r="6" />
              <circle className="dk-dot" r="5" />
              {labels && <text className="dk-lbl" x="10" y="4">{o.n}</text>}
            </g>
          </g>
        ))}
      </g>
    </svg>
  );
}
