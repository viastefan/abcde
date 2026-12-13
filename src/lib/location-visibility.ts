/**
 * Standort-Sichtbarkeit (Team-Paket, 13.12.2026 — Stefans Master-Prompt
 * „Team-Container + Standort"): Jede Person wählt SELBST, wer ihren
 * Standort während einer laufenden Schicht sehen darf.
 *
 *   team  — alle Kolleginnen und Kollegen sehen das Objekt (und den
 *           Live-Punkt, wenn Live-Standort an ist)
 *   admin — nur der Admin; Kolleginnen sehen „im Einsatz" ohne Ort
 *   none  — niemand bekommt einen Live-Standort; erfasst bleibt nur der
 *           Start-Standort der Schicht (Basis-Regel), den der Admin sieht
 *
 * Die persönliche Wahl geht immer vor; nur wer nie gewählt hat, bekommt
 * die Firmen-Voreinstellung, und ohne diese gilt „admin" (sparsam).
 *
 * Diese Datei ist rein (keine Imports zur Laufzeit) und wird von
 * scripts/test-location-visibility.mjs geprüft: 3 Stufen × 3 Betrachter.
 * JEDE Standort-Ausgabe an andere Personen läuft durch `visibleLocation`.
 */

export type LocationVisibility = "team" | "admin" | "none";
export const LOCATION_VISIBILITIES: LocationVisibility[] = ["team", "admin", "none"];
export const DEFAULT_LOCATION_VISIBILITY: LocationVisibility = "admin";

export function isLocationVisibility(v: unknown): v is LocationVisibility {
  return v === "team" || v === "admin" || v === "none";
}

/** Gültige Stufe einer Person: eigene Wahl > Firmen-Voreinstellung > „admin". */
export function effectiveVisibility(
  own: unknown,
  companyDefault?: unknown,
): LocationVisibility {
  if (isLocationVisibility(own)) return own;
  if (isLocationVisibility(companyDefault)) return companyDefault;
  return DEFAULT_LOCATION_VISIBILITY;
}

/** Wer schaut? self = die Person selbst. */
export type LocationViewer = "self" | "admin" | "worker" | "client";

export type GeoPoint = { lat: number; lng: number; at?: string };

export type LocationFacts = {
  visibility: LocationVisibility;
  /** Objekt der laufenden Schicht (Schicht-Kontext). */
  site?: string;
  /** Start-Standort der Schicht (Basis-Regel). */
  start?: GeoPoint;
  /** Live-Position — nur vorhanden, wenn Opt-in + Freigabe + frisch. */
  live?: GeoPoint;
  /** Adresse des Objekts (Rückfall für die Karte des Admins). */
  sitePoint?: GeoPoint;
};

export type VisibleLocation = {
  site?: string;
  geo?: GeoPoint & { kind: "live" | "start" | "site" };
};

/**
 * Was ein Betrachter vom Standort einer Person sehen darf.
 * Negativ-Regeln (getestet):
 *  - client sieht nie etwas;
 *  - worker sieht bei „admin"/„none" weder Objekt noch Punkt, bei
 *    „team" das Objekt und NUR den Live-Punkt (nie den Start-Punkt);
 *  - admin sieht bei „none" nie den Live-Punkt, nur Start/Objekt.
 */
export function visibleLocation(viewer: LocationViewer, f: LocationFacts): VisibleLocation {
  if (viewer === "client") return {};
  if (viewer === "self") {
    const geo = f.live
      ? { ...f.live, kind: "live" as const }
      : f.start
        ? { ...f.start, kind: "start" as const }
        : undefined;
    return { site: f.site, geo };
  }
  if (viewer === "admin") {
    const live = f.visibility === "none" ? undefined : f.live;
    const geo = live
      ? { ...live, kind: "live" as const }
      : f.start
        ? { ...f.start, kind: "start" as const }
        : f.sitePoint
          ? { ...f.sitePoint, kind: "site" as const }
          : undefined;
    return { site: f.site, geo };
  }
  // worker (Kollegin)
  if (f.visibility !== "team") return {};
  return { site: f.site, geo: f.live ? { ...f.live, kind: "live" as const } : undefined };
}

/** Darf überhaupt eine Live-Position angenommen werden? */
export function liveAllowed(visibility: LocationVisibility, optIn: boolean): boolean {
  return optIn && visibility !== "none";
}

/** Offener Satz für die Person selbst: was gilt gerade? */
export function visibilitySentence(opts: {
  visibility: LocationVisibility;
  optIn: boolean;
  approved: boolean;
  solo?: boolean;
}): string {
  const { visibility, optIn, approved, solo } = opts;
  if (solo) return optIn ? "Live-Standort ist an. Er gilt nur für dich." : "Live-Standort ist aus.";
  if (visibility === "none" || !optIn) {
    return visibility === "admin" || visibility === "team"
      ? "Live-Standort ist aus. Beim Schichtstart sieht dein Admin nur den Start-Ort."
      : "Niemand sieht deinen Live-Standort. Beim Schichtstart sieht dein Admin nur den Start-Ort.";
  }
  if (!approved) return "Live-Standort ist an, wartet aber noch auf die Freigabe deines Admins.";
  return visibility === "team"
    ? "Während deiner Schicht sieht dein Team, wo du bist."
    : "Während deiner Schicht sieht nur dein Admin, wo du bist.";
}
