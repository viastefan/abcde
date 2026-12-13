"use client";

import { useState } from "react";

/**
 * Quadratische Mini-Karte (Stefan, 13.12.2026): ein Punkt auf einer
 * kleinen Karte, z. B. wo jemand gerade arbeitet. 3×3 Kacheln, der
 * Punkt sitzt immer genau in der Mitte. Ohne Standort oder wenn die
 * Kacheln nicht laden, bleibt ein ruhiger Kartengrund mit Ortszeichen —
 * nie ein kaputtes Bild.
 */
const TILE = 256;

function tileFor(lat: number, lng: number, zoom: number) {
  const n = 2 ** zoom;
  const x = ((lng + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  return { x, y };
}

export default function MiniMap({
  lat,
  lng,
  size = 60,
  zoom = 15,
  live = false,
  className = "",
}: {
  lat?: number;
  lng?: number;
  size?: number;
  zoom?: number;
  /** Live-Position: Punkt atmet leise. */
  live?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const has = typeof lat === "number" && typeof lng === "number" && !failed;
  // Kacheln in halber Größe zeichnen: wirkt bei 60 px wie ein Stadtplan-Ausschnitt.
  const scale = 0.5;
  const t = has ? tileFor(lat!, lng!, zoom) : null;
  const tx = t ? Math.floor(t.x) : 0;
  const ty = t ? Math.floor(t.y) : 0;
  const px = t ? (t.x - tx) * TILE * scale : 0;
  const py = t ? (t.y - ty) * TILE * scale : 0;
  const s = TILE * scale;

  return (
    <span
      className={`map-ground relative block shrink-0 overflow-hidden rounded-[14px] ${className}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {has &&
        [-1, 0, 1].map((dy) =>
          [-1, 0, 1].map((dx) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${dx}:${dy}`}
              src={`https://tile.openstreetmap.org/${zoom}/${tx + dx}/${ty + dy}.png`}
              alt=""
              draggable={false}
              loading="lazy"
              onError={() => setFailed(true)}
              className="map-tile absolute max-w-none select-none"
              style={{
                width: s,
                height: s,
                left: size / 2 - px + dx * s,
                top: size / 2 - py + dy * s,
              }}
            />
          )),
        )}
      {has ? (
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          {live && <span className="absolute inset-0 -m-1.5 animate-ping rounded-full bg-[#1a1916]/30" />}
          <span className="relative block h-3 w-3 rounded-full bg-[#1a1916] ring-[2.5px] ring-white shadow-[0_1px_4px_rgba(0,0,0,0.3)]" />
        </span>
      ) : (
        <span className="absolute inset-0 grid place-items-center text-faint">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 21.7S5.3 15.9 5.3 10.6a6.7 6.7 0 1 1 13.4 0c0 5.3-6.7 11.1-6.7 11.1Zm0-9a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6Z" />
          </svg>
        </span>
      )}
    </span>
  );
}
