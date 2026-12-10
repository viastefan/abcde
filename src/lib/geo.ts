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

/**
 * Prüft einen Stempel gegen den Radius des passenden Einsatzorts.
 * Gibt eine Markierung zurück, wenn der Stempel außerhalb liegt — sonst null.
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
  if (!site) return null;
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
