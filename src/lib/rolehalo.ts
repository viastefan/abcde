/**
 * Rollen-Anzeige (Stefan, 13.12.2026, 07:41 Uhr): „Irgendwo in der
 * App muss ich sehen, ob ich Admin oder Mitarbeiter bin."
 *
 * Das Haupt-Zeichen ist ein dezenter Gradient-Ton direkt hinter dem
 * eigenen Profilbild im Header. Seine Farben stammen aus dem
 * Profilbild selbst (Foto: dominante Bild-Farben; Initialen-Avatar:
 * dessen stabile Farbe aus lib/avatar). Die ROLLE liest man an der
 * TIEFE: Admin = deutlich dunkler/tiefer, Mitarbeiter = heller/
 * leichter, Kunde = ruhig neutral. Ob der Verlauf ANIMIERT läuft,
 * entscheidet der Tarif (lib/tarif.ts): volle Wirkung erst ab
 * Plus (team) / Ultra — darunter nur ein statischer, dünner Ring.
 */
import { avatarColor } from "./avatar";

export type RoleKind = "admin" | "worker" | "client";

/** Rolle aus den echten Sitzungs-/Firmen-Daten ableiten. */
export function roleKindOf(opts: { isAdmin: boolean; memberRole?: string | null }): RoleKind {
  if (opts.memberRole === "client") return "client";
  return opts.isAdmin ? "admin" : "worker";
}

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

function toHex([r, g, b]: [number, number, number]): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Farbe abdunkeln (f < 1) bzw. aufhellen (f > 1, Richtung Weiß). */
export function shade(hex: string, f: number): string {
  const rgb = parseHex(hex);
  if (f <= 1) return toHex([rgb[0] * f, rgb[1] * f, rgb[2] * f]);
  const t = Math.min(1, f - 1);
  return toHex([rgb[0] + (255 - rgb[0]) * t, rgb[1] + (255 - rgb[1]) * t, rgb[2] + (255 - rgb[2]) * t]);
}

/** Zwei Farben mischen (t = Anteil der zweiten Farbe). */
export function mixHex(a: string, b: string, t: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  return toHex([ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t]);
}

export interface HaloColors {
  /** Verlauf-Farben (von → über → von) für den animierten Zustand. */
  c1: string;
  c2: string;
  /** Ring-Farbe für den statischen Zustand (unter Plus). */
  ring: string;
  /** Grund-Farbe für das Sidebar-Zeichen. */
  mark: string;
}

/**
 * Aus EINER Basis-Farbe (Profilbild bzw. Avatar-Farbe) die komplette
 * Rollen-Farbwelt ableiten: Admin tief, Mitarbeiter leicht, Kunde
 * neutral-ruhig (entsättigt).
 */
export function haloColors(base: string, second: string, role: RoleKind): HaloColors {
  if (role === "admin") {
    return {
      // Tiefes Grund-Ton + ein sichtbar hellerer Schweif, damit die
      // langsame Drehung des Verlaufs erkennbar bleibt — insgesamt
      // aber klar die dunkelste der drei Rollen-Fassungen.
      // Tief, aber farbig — nie ein grauer Schatten (13.12.2026).
      c1: shade(base, 0.62),
      c2: shade(second, 0.82),
      ring: shade(base, 0.74),
      mark: shade(base, 0.48),
    };
  }
  if (role === "client") {
    const calm1 = mixHex(base, "#8a8f98", 0.62);
    const calm2 = mixHex(second, "#8a8f98", 0.62);
    return {
      c1: shade(calm1, 0.82),
      c2: shade(calm2, 1.12),
      ring: shade(calm1, 0.85),
      mark: shade(calm1, 0.8),
    };
  }
  return {
    c1: shade(base, 1.18),
    c2: shade(second, 1.5),
    ring: shade(base, 1.32),
    mark: shade(base, 0.92),
  };
}

/** Basis-Farben ohne Foto: die stabile Avatar-Farbe der Person. */
export function seedColors(seed: string): { base: string; second: string } {
  const base = avatarColor(seed);
  return { base, second: shade(base, 1.45) };
}
