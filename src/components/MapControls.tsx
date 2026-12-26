"use client";

/**
 * Karten-Bedienung (Team-Paket, 13.12.2026 — Stefans Wunsch): in JEDER
 * Karten-Ansicht kleine runde Glas-Tasten zum Zoomen (+ / −) und ein
 * kleines Google-Maps-Zeichen, das genau diese Stelle in Google Maps
 * öffnet. Wird von GoogleMap und LightMap eingebunden — eine Stelle,
 * überall gleich.
 */
export function googleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** Kleines Google-Maps-Zeichen (Pin-Motiv in den vier Google-Farben). */
export function GoogleMapsMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <defs>
        <clipPath id="gm-pin">
          <path d="M12 1.6c-4.3 0-7.6 3.3-7.6 7.5 0 5.6 7.6 13.3 7.6 13.3s7.6-7.7 7.6-13.3c0-4.2-3.3-7.5-7.6-7.5Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#gm-pin)">
        <polygon points="12,9.1 4,0 24,0 24,6" fill="#EA4335" />
        <polygon points="12,9.1 4,0 0,0 0,14" fill="#506983" />
        <polygon points="12,9.1 0,14 0,24 8,24" fill="#5279a9" />
        <polygon points="12,9.1 8,24 24,24 24,6" fill="#334c6b" />
      </g>
      <circle cx="12" cy="9.1" r="2.9" fill="#fff" />
    </svg>
  );
}

export default function MapControls({
  onZoomIn,
  onZoomOut,
  canIn = true,
  canOut = true,
  lat,
  lng,
  bottomOffset = 10,
}: {
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  canIn?: boolean;
  canOut?: boolean;
  /** Stelle für das Google-Zeichen — ohne Punkt kein Zeichen. */
  lat?: number;
  lng?: number;
  bottomOffset?: number;
}) {
  const hasPoint = typeof lat === "number" && typeof lng === "number";
  return (
    <>
      {onZoomIn && onZoomOut && (
        <div className="absolute right-2.5 top-2.5 z-20 flex flex-col gap-1.5">
          <button type="button" className="map-ctrl" onClick={onZoomIn} disabled={!canIn} aria-label="Hineinzoomen">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <button type="button" className="map-ctrl" onClick={onZoomOut} disabled={!canOut} aria-label="Herauszoomen">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
              <path d="M5 12h14" />
            </svg>
          </button>
        </div>
      )}
      {hasPoint && (
        <a
          href={googleMapsUrl(lat!, lng!)}
          target="_blank"
          rel="noreferrer"
          className="map-ctrl absolute right-2.5 z-20"
          style={{ bottom: bottomOffset }}
          aria-label="Diese Stelle in Google Maps öffnen"
          title="In Google Maps öffnen"
        >
          <GoogleMapsMark />
        </a>
      )}
    </>
  );
}
