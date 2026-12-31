"use client";

import { useMemo, useEffect, useRef, useState } from "react";
import LightMap, { type LightMapMarker } from "./LightMap";
import MapControls from "./MapControls";

import { WordLoader } from "./Logo";
/**
 * ECHTE Google-Maps-Karte (Stefan, 11.12.2026): Lädt die Google
 * Maps JavaScript API mit dem Env-Key (GOOGLE_MAPS_API_KEY über
 * /api/maps/config) und zeigt die Live-Standorte (laufende Schichten,
 * nur im bestehenden Standort-Opt-in) + Objekte als Marker.
 * Ruhiger Stil (wenig Chrom, helle Karte), Marker antippen → kleine
 * Info-Karte wie bei Google. Fehlt der Key oder lädt die API nicht,
 * bleibt die eingebaute LightMap als Rückfall sichtbar — nichts wird
 * vorgetäuscht.
 */

type GMap = {
  setCenter: (c: { lat: number; lng: number }) => void;
  getZoom: () => number | undefined;
  setZoom: (z: number) => void;
  fitBounds: (b: unknown, pad?: number) => void;
};
type GMarker = { setMap: (m: GMap | null) => void; addListener: (ev: string, fn: () => void) => void };
type GLib = {
  Map: new (el: HTMLElement, opts: Record<string, unknown>) => GMap;
  Marker: new (opts: Record<string, unknown>) => GMarker;
  LatLngBounds: new () => { extend: (c: { lat: number; lng: number }) => void };
  InfoWindow: new (opts: Record<string, unknown>) => {
    open: (o: Record<string, unknown>) => void;
    setContent: (c: string) => void;
  };
  SymbolPath: { CIRCLE: number };
};

declare global {
  interface Window {
    google?: { maps: GLib };
    __schiftaMapsPromise?: Promise<GLib | null>;
  }
}

function loadGoogle(key: string): Promise<GLib | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (!window.__schiftaMapsPromise) {
    window.__schiftaMapsPromise = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly`;
      script.async = true;
      script.onload = () => resolve(window.google?.maps ?? null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }
  return window.__schiftaMapsPromise;
}

function pinIcon(): string {
  // Glas-Nadel wie auf dem iPhone (`GlassPin`): heller, leicht durchscheinender Tropfen mit hellblauer Perle (Stefan, 26.12.2026, 23:37).
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="70" viewBox="-7 -4 60 70"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".94"/><stop offset="1" stop-color="#e3f0fe" stop-opacity=".78"/></linearGradient><linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dbcfa"/><stop offset="1" stop-color="#4b9bf0"/></linearGradient><filter id="s" x="-30%" y="-20%" width="160%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".2"/></filter></defs><path filter="url(#s)" d="M10.07 42.02A23 23 0 1 1 35.93 42.02Q29.46 46.42 25.3 53.59Q23 55.89 20.7 53.59Q16.54 46.42 10.07 42.02Z" fill="url(#g)" stroke="#fff" stroke-opacity=".95"/><circle cx="23" cy="23" r="9.2" fill="url(#p)"/></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function liveIcon(): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='34' height='34' viewBox='0 0 34 34'><circle cx='17' cy='17' r='15' fill='#48463f' opacity='0.25'/><circle cx='17' cy='17' r='9' fill='#48463f' stroke='white' stroke-width='3'/></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const CALM_STYLES = [
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "administrative", elementType: "labels", stylers: [{ saturation: -60 }] },
  { featureType: "landscape", stylers: [{ saturation: -40 }, { lightness: 30 }] },
  { featureType: "water", stylers: [{ saturation: -30 }, { lightness: 20 }] },
];

/** Dunkle Karte für den Darkmode: tiefe, ruhige Flächen, helle Namen. */
const NIGHT_STYLES = [
  { elementType: "geometry", stylers: [{ color: "#0c0d0f" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#9e9fa0" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#121314" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2687ed" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#68696a" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0c0d0f" }] },
];

/** Objekte ohne genaue Adresse haben 0/0 (lib/sitelink): kein Punkt, und ganz ohne Punkt keine Karte. */
export default function GoogleMap(props: Parameters<typeof MapView>[0]) {
  const known = useMemo(() => props.markers.filter((m) => m.lat || m.lng), [props.markers]);
  if (props.markers.length > 0 && known.length === 0) return null;
  return <MapView {...props} markers={known} />;
}

function MapView({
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
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GMap | null>(null);
  const [embedZoom, setEmbedZoom] = useState<number | null>(null);
  const [mode, setMode] = useState<"pruefen" | "google" | "fallback">("pruefen");
  const markersRef = useRef(markers);
  markersRef.current = markers;

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await fetch("/api/maps/config", { cache: "no-store" }).catch(() => null);
      const cfg = res?.ok ? await res.json().catch(() => null) : null;
      if (!alive) return;
      if (!cfg?.available || !cfg.key) {
        setMode("fallback");
        return;
      }
      const lib = await loadGoogle(String(cfg.key));
      if (!alive) return;
      if (!lib || !elRef.current) {
        setMode("fallback");
        return;
      }
      setMode("google");
      const list = markersRef.current;
      const center = list.length
        ? { lat: list.reduce((a, m) => a + m.lat, 0) / list.length, lng: list.reduce((a, m) => a + m.lng, 0) / list.length }
        : { lat: 48.137, lng: 11.575 };
      const map = new lib.Map(elRef.current, {
        center,
        zoom: list.length > 1 ? 12 : 15,
        disableDefaultUI: true,
        // Eigene runde Glas-Tasten statt der Google-Bedienelemente.
        zoomControl: false,
        styles: document.documentElement.classList.contains("dark") ? NIGHT_STYLES : CALM_STYLES,
        backgroundColor: document.documentElement.classList.contains("dark") ? "#0c0d0f" : "#f0f0f3",
        // Zwei Finger zoomen und schieben, ein Finger scrollt die Seite weiter.
        gestureHandling: "cooperative",
        clickableIcons: false,
        keyboardShortcuts: false,
        isFractionalZoomEnabled: true,
      });
      mapRef.current = map;
      const info = new lib.InfoWindow({});
      const bounds = new lib.LatLngBounds();
      for (const m of list) {
        const marker = new lib.Marker({
          position: { lat: m.lat, lng: m.lng },
          map,
          title: m.label,
          icon: m.live
            ? { url: liveIcon(), scaledSize: { width: 34, height: 34 } }
            : { url: pinIcon(), scaledSize: { width: 51, height: 60 } },
        });
        bounds.extend({ lat: m.lat, lng: m.lng });
        marker.addListener("click", () => {
          info.setContent(
            `<div style="font-family:system-ui;font-size:13px;line-height:1.45"><strong>${m.label}</strong>${m.sub ? `<br/>${m.sub}` : ""}</div>`,
          );
          info.open({ map, anchor: marker });
        });
      }
      if (list.length > 1) map.fitBounds(bounds, 48);
    })();
    return () => {
      alive = false;
    };
    // Die Karte wird einmal aufgebaut; Marker-Wechsel laufen über die LightMap-
    // Daten desselben Feeds und erscheinen beim nächsten Aufbau/Reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (mode === "fallback") {
    // Ohne Maps-Schlüssel (oder wenn die API nicht lädt) trotzdem die
    // echte Google-Karte: die schlüssellose Einbettung, ruhig und ohne
    // Bedienelemente-Gewusel. Nur ohne jeden Punkt die helle Ersatzkarte.
    if (!markers.length) return <LightMap markers={markers} height={height} plain={plain} controls={controls} />;
    const lat = markers.reduce((a, m) => a + m.lat, 0) / markers.length;
    const lng = markers.reduce((a, m) => a + m.lng, 0) / markers.length;
    const z = embedZoom ?? (markers.length > 1 ? 13 : 16);
    return (
      <div style={{ height }} className="gmap-embed map-ground relative w-full overflow-hidden">
        {controls && (
          <MapControls
            onZoomIn={() => setEmbedZoom(Math.min(20, z + 1))}
            onZoomOut={() => setEmbedZoom(Math.max(3, z - 1))}
            canIn={z < 20}
            canOut={z > 3}
            lat={lat}
            lng={lng}
          />
        )}
        <iframe
          key={z}
          title="Google Maps"
          src={`https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}&z=${z}&hl=de&output=embed`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
          /* Bedienbar (13.12.2026): mit zwei Fingern zoomen und schieben.
             Googles Ortskarte oben und die Leiste unten liegen außerhalb
             des sichtbaren Ausschnitts (gleich viel oben wie unten, damit
             der Punkt in der Mitte bleibt). */
          className="gmap-frame absolute -left-px -top-[112px] h-[calc(100%+224px)] w-[calc(100%+2px)] border-0"
        />
        <span aria-hidden className="gmap-top pointer-events-none absolute inset-x-0 top-0 z-[1] h-10" />
      </div>
    );
  }
  return (
    <div style={{ height }} className="map-ground relative w-full overflow-hidden">
      <div ref={elRef} className="absolute inset-0" aria-label="Google-Maps-Karte mit Live-Standorten" />
      {controls && mode === "google" && markers.length > 0 && (
        <MapControls
          onZoomIn={() => {
            const m = mapRef.current;
            if (m) m.setZoom(Math.min(21, (m.getZoom() ?? 14) + 1));
          }}
          onZoomOut={() => {
            const m = mapRef.current;
            if (m) m.setZoom(Math.max(3, (m.getZoom() ?? 14) - 1));
          }}
          lat={markers.reduce((a, m) => a + m.lat, 0) / markers.length}
          lng={markers.reduce((a, m) => a + m.lng, 0) / markers.length}
        />
      )}
      {mode === "pruefen" && (
        <div className="absolute inset-0 grid place-items-center">
          <WordLoader geduld size={26} text="Karte lädt …" />
        </div>
      )}
    </div>
  );
}
