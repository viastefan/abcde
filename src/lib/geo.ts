/**
 * Standort-Logik für den Radius-Alarm: Entfernung zwischen zwei Punkten
 * (Haversine) und der Abgleich eines Schicht-Labels mit den Einsatzorten
 * der Firma. Reine Kennzeichnung — hier wird nichts blockiert.
 */
import type { GeoFlag, GeoPoint, JobSite } from "./types";

/** Entfernung zweier Punkte in Metern (Haversine). */
export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Einsatzort zu einem Schicht-Label finden: exakter Name oder der Ortsname
 * kommt im Label vor (z. B. Label „Fitnessstudio Landshut", Ort „Fitnessstudio").
 * Ohne Label oder ohne Treffer gibt es keine Prüfung.
 */
export function matchSite(sites: JobSite[] | undefined, label: string | undefined): JobSite | null {
  if (!sites?.length || !label) return null;
  const wanted = normalize(label);
  if (!wanted) return null;
  return (
    sites.find((s) => normalize(s.name) === wanted) ||
    sites.find((s) => wanted.includes(normalize(s.name))) ||
    sites.find((s) => normalize(s.name).includes(wanted)) ||
    null
  );
}

/** Objekt-Abgleich eines Starts (Bündel 11): Welches Objekt gehört
    zu diesem Start, wie weit ist es weg, liegt der Start im
    erlaubten Bereich? Grundlage aller Standort-Anzeigen (Worker,
    Stundenzettel, Admin-Live). Ohne Standort/Label/Treffer: null. */
export type SiteMatch = {
  site: JobSite;
  /** Gemessene Entfernung Start ↔ Objekt in Metern (gerundet). */
  distanceM: number;
  /** true = innerhalb des Objekt-Radius. */
  within: boolean;
};

export function siteMatchFor(
  sites: JobSite[] | undefined,
  label: string | undefined,
  geo: GeoPoint | undefined,
): SiteMatch | null {
  if (!geo) return null;
  const site = matchSite(sites, label);
  if (!site) return null;
  const distanceM = Math.round(distanceMeters(geo, site));
  return { site, distanceM, within: distanceM <= site.radiusM };
}

/** OpenStreetMap-Punkt-Link (ohne Schlüssel): zeigt genau einen
    Start-Punkt auf der Karte. */
/** Ziel für Google Maps: genauer Punkt, sonst die Adresse. */
export function mapsDest(site: { lat?: number; lng?: number; address?: string; name?: string }): string {
  return site.lat || site.lng ? `${site.lat},${site.lng}` : encodeURIComponent(site.address || site.name || "");
}

export function osmPointUrl(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
}

/**
 * OpenStreetMap-Einbettung (ohne Schlüssel): Karte um die übergebenen
 * Punkte, der erste Punkt trägt den Pin. Für die Admin-Live-Übersicht —
 * gezeigt werden Start-Punkte, keine Verläufe.
 */
export function osmEmbedUrl(points: { lat: number; lng: number }[]): string | null {
  if (!points.length) return null;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const padLat = Math.max((Math.max(...lats) - Math.min(...lats)) * 0.6, 0.004);
  const padLng = Math.max((Math.max(...lngs) - Math.min(...lngs)) * 0.6, 0.004);
  const bbox = [
    Math.min(...lngs) - padLng,
    Math.min(...lats) - padLat,
    Math.max(...lngs) + padLng,
    Math.max(...lats) + padLat,
  ]
    .map((n) => n.toFixed(6))
    .join(",");
  const first = points[0];
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${first.lat},${first.lng}`;
}

/** Kurze Koordinaten-Anzeige: „48.54432, 12.14685“. */
export function coordsText(geo: { lat: number; lng: number }): string {
  return `${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)}`;
}

/**
 * Prüft einen Start gegen den Radius des passenden Einsatzorts.
 * Gibt eine Markierung zurück, wenn der Start außerhalb liegt — sonst null.
 * Ohne Standort, ohne Label oder ohne passenden Ort: keine Markierung.
 */
export function evaluateGeoFlag(opts: {
  sites: JobSite[] | undefined;
  label?: string;
  geo?: GeoPoint;
  at: "start" | "stop";
}): GeoFlag | null {
  if (!opts.geo) return null;
  const site = matchSite(opts.sites, opts.label);
  if (!site || (!site.lat && !site.lng)) return null;
  const distance = distanceMeters(opts.geo, site);
  if (distance <= site.radiusM) return null;
  return {
    siteName: site.name,
    distanceM: Math.round(distance),
    radiusM: site.radiusM,
    at: opts.at,
    flaggedAt: new Date().toISOString(),
  };
}

/** Das Objekt, an dem jemand gerade steht (Radius plus etwas Luft, höchstens 400 m). */
export function nearestSite(sites: JobSite[], here: { lat: number; lng: number }): JobSite | null {
  let best: { s: JobSite; d: number } | null = null;
  for (const s of sites) {
    if (typeof s.lat !== "number" || typeof s.lng !== "number" || (!s.lat && !s.lng)) continue;
    const d = distanceMeters(here, { lat: s.lat, lng: s.lng });
    if (!best || d < best.d) best = { s, d };
  }
  return best && best.d <= 400 ? best.s : null;
}
