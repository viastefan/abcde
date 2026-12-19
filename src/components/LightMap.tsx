"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import LiveDot from "./LiveDot";
import MapControls from "./MapControls";

/**
 * Helle Karte im Apple-Maps-Stil (Stefan, 11.12.2026): ruhige,
 * helle Basiskarte (OpenStreetMap-Kacheln, per CSS-Filter hell und
 * ruhig gehalten — KEIN CARTO mehr: dessen Kacheln zeigten ein
 * „API KEY REQUIRED"-Wasserzeichen, Stefan, 23:00 Uhr), minimale
 * Bedienelemente (keine Zoom-Knöpfe, kein Chrom), einfache klare
 * Marker. Das einzige starke Signal ist der dicke grüne Live-Puls
 * (LiveDot) bei Personen im Einsatz. Marker antippen → kleine,
 * schlichte Karte mit Objekt/Person. Eigene, gekapselte Komponente
 * (Web-Mercator-Projektion + Kacheln), damit sie austauschbar bleibt.
 */
export type LightMapMarker = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  sub?: string;
  live?: boolean;
  paused?: boolean;
  /** Avatar-Element (Person) — sonst Objekt-Pin in `color`. */
  avatar?: ReactNode;
  color?: string;
  href?: string;
};

const TILE = 256;
function project(lat: number, lng: number, zoom: number) {
  const size = TILE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * size;
  const sin = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size;
  return { x, y };
}

/** Ruhige Objekt-Farben (Stundello-Palette, keine Verläufe). */
// Objektfarben nur aus der Marke (14.12.2026): Tinte, Kupfer, warme Grau-
// und Sandtöne — kein Gelb, kein Grün, kein Pink mehr.
const SITE_COLORS = ["#0d1742", "#0a60e8", "#8a7f72", "#5e5850", "#7c8ca3", "#a89b8b", "#2e3f5c", "#b8a58c"];
export function siteColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (Math.imul(h, 31) + name.charCodeAt(i)) | 0;
  return SITE_COLORS[Math.abs(h) % SITE_COLORS.length];
}

export default function LightMap({
  markers,
  height = 260,
  plain = false,
  controls = true,
}: {
  markers: LightMapMarker[];
  height?: number;
  /** Ohne eigene Rundung und Kante: die Hülle außen gibt die Form. */
  plain?: boolean;
  /** Zoom-Tasten + Google-Maps-Zeichen (Team-Paket, Standard an). */
  controls?: boolean;
}) {
  const [zoomDelta, setZoomDelta] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 840, h: height });
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Wie in KiFigur: rAF-Drossel + Änderungs-Guard gegen
    // „ResizeObserver loop"-Fehler in WebKit.
    let raf = 0;
    const measure = () => {
      raf = 0;
      const w = el.clientWidth;
      const h = el.clientHeight;
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const view = useMemo(() => {
    if (!markers.length) return null;
    const lats = markers.map((m) => m.lat);
    const lngs = markers.map((m) => m.lng);
    const cLat = (Math.max(...lats) + Math.min(...lats)) / 2;
    const cLng = (Math.max(...lngs) + Math.min(...lngs)) / 2;
    let zoom = 15;
    for (let z = 17; z >= 10; z--) {
      const pts = markers.map((m) => project(m.lat, m.lng, z));
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      if (
        Math.max(...xs) - Math.min(...xs) <= size.w - 110 &&
        Math.max(...ys) - Math.min(...ys) <= size.h - 110
      ) {
        zoom = z;
        break;
      }
      zoom = z;
    }
    const center = project(cLat, cLng, zoom);
    return { zoom, center };
  }, [markers, size]);

  if (!view || markers.length === 0) return null;
  const zoom = Math.min(19, Math.max(3, view.zoom + zoomDelta));
  // Mitte bleibt dieselbe geografische Stelle, nur die Stufe wechselt.
  const scaleF = Math.pow(2, zoom - view.zoom);
  const center = { x: view.center.x * scaleF, y: view.center.y * scaleF };
  const midLat = markers.reduce((a, m) => a + m.lat, 0) / markers.length;
  const midLng = markers.reduce((a, m) => a + m.lng, 0) / markers.length;
  const originX = center.x - size.w / 2;
  const originY = center.y - size.h / 2;
  const tx0 = Math.floor(originX / TILE);
  const ty0 = Math.floor(originY / TILE);
  const tilesX = Math.ceil(size.w / TILE) + 1;
  const tilesY = Math.ceil(size.h / TILE) + 1;
  const maxTile = Math.pow(2, zoom) - 1;
  const tiles: { x: number; y: number; left: number; top: number }[] = [];
  for (let i = 0; i < tilesX; i++) {
    for (let j = 0; j < tilesY; j++) {
      const x = tx0 + i;
      const y = ty0 + j;
      if (x < 0 || y < 0 || x > maxTile || y > maxTile) continue;
      tiles.push({ x, y, left: x * TILE - originX, top: y * TILE - originY });
    }
  }
  const pos = (m: LightMapMarker) => {
    const p = project(m.lat, m.lng, zoom);
    return { left: p.x - originX, top: p.y - originY };
  };
  const sel = markers.find((m) => m.id === selected) || null;
  const anyLive = markers.some((m) => m.live);

  return (
    <div
      ref={ref}
      className={`map-ground relative w-full overflow-hidden ${plain ? "" : "rounded-panel ring-1 ring-line"}`}
      style={{ height }}
      role="application"
      aria-label="Karte der Einsatzorte"
    >
      {tiles.map((t) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${t.x}-${t.y}`}
          src={`https://tile.openstreetmap.org/${zoom}/${t.x}/${t.y}.png`}
          alt=""
          aria-hidden
          draggable={false}
          className="map-tile absolute select-none"
          style={{ left: t.left, top: t.top, width: TILE, height: TILE }}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.visibility = "hidden";
          }}
        />
      ))}

      {anyLive && (
        <span className="absolute left-3 top-3 z-10 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-[12.5px] font-bold tracking-tight shadow-sm ring-1 ring-line backdrop-blur">
          <LiveDot /> Live
        </span>
      )}

      {markers.map((m) => {
        const p = pos(m);
        const isSel = selected === m.id;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => setSelected(isSel ? null : m.id)}
            aria-label={`${m.label}${m.sub ? ` — ${m.sub}` : ""}`}
            className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
            style={{ left: p.left, top: p.top }}
          >
            {m.avatar ? (
              <span className={`relative block rounded-full ring-2 ${isSel ? "ring-primary" : "ring-white"} shadow-md`}>
                {m.avatar}
                {m.live && (
                  <span className="absolute -bottom-1 -right-1 scale-[0.66]">
                    <LiveDot />
                  </span>
                )}
                {m.paused && (
                  <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-pause ring-2 ring-white" aria-hidden />
                )}
              </span>
            ) : (
              <span
                className={`block h-4 w-4 rounded-full ring-[2.5px] ring-white shadow-md ${isSel ? "scale-125" : ""} transition-transform`}
                style={{ backgroundColor: m.color || "#0d1742" }}
                aria-hidden
              />
            )}
          </button>
        );
      })}

      {sel && (
        <div
          className="pop-in absolute z-20 w-[220px] -translate-x-1/2 rounded-[16px] bg-white p-3.5 shadow-pop ring-1 ring-line"
          style={{
            left: Math.min(Math.max(pos(sel).left, 118), size.w - 118),
            top: Math.max(pos(sel).top - 14, 8),
            transform: `translate(-50%, ${pos(sel).top > 150 ? "-100%" : "24px"})`,
          }}
          role="dialog"
          aria-label={sel.label}
        >
          <p className="flex items-center gap-2 text-[14.5px] font-bold tracking-tight">
            {sel.live && <LiveDot />}
            <span className="truncate">{sel.label}</span>
          </p>
          {sel.sub && <p className="mt-0.5 text-[13px] font-medium leading-snug text-soft">{sel.sub}</p>}
          {sel.href && (
            <a
              href={sel.href}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-block text-[13px] font-semibold text-primary"
            >
              In Karten öffnen →
            </a>
          )}
        </div>
      )}

      {controls && (
        <MapControls
          onZoomIn={() => setZoomDelta((d) => d + 1)}
          onZoomOut={() => setZoomDelta((d) => d - 1)}
          canIn={zoom < 19}
          canOut={zoom > 3}
          lat={midLat}
          lng={midLng}
        />
      )}
      <span className={`absolute bottom-1.5 z-10 text-[10px] font-medium text-ink/45 dark:text-ink/40 ${controls ? "left-2.5" : "right-2"}`}>
        © OpenStreetMap
      </span>
    </div>
  );
}
