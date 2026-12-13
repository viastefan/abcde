/**
 * Standard-Avatare (Bündel 10): Wer kein Foto hat, bekommt keinen
 * grauen Platzhalter, sondern seine Initialen auf einer ruhigen
 * Marken-Farbfläche. Die Farbe wird stabil aus E-Mail/Name abgeleitet
 * (gleiche Person = immer dieselbe Farbe, überall in der App).
 * Palette = gedeckte Farben des Farb-Systems (Primär/Sekundär +
 * Bereichs-Farben aus lib/taskicons), Weiß als Schrift.
 */
// Ruhiger, seriöser (Paket „ui", 13.12.2026): dieselben Farbfamilien,
// aber gedeckt — keine grellen Kreise mehr. Weiß darauf ≥ 4,5:1.
// Petrol/Mint-Umstellung (13.12.2026): wenige, ruhige Töne — Petrol,
// Salbei und warmes Steingrau. Kein Blau, kein Lila.
const AVATAR_COLORS = [
  "#2f6b5f",
  "#4f6f68",
  "#224949",
  "#5d7a6e",
  "#6b675c",
  "#3e5c55",
  "#7a6f5e",
  "#456e66",
] as const;

/** Stabiler Farb-Index aus einem Seed (E-Mail bevorzugt, sonst Name). */
export function avatarColor(seed: string): string {
  const s = (seed || "").trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

/** Initialen aus einem Namen (max. 2 Buchstaben). */
export function nameInitials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
