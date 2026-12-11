/**
 * Standard-Avatare (Bündel 10): Wer kein Foto hat, bekommt keinen
 * grauen Platzhalter, sondern seine Initialen auf einer ruhigen
 * Marken-Farbfläche. Die Farbe wird stabil aus E-Mail/Name abgeleitet
 * (gleiche Person = immer dieselbe Farbe, überall in der App).
 * Palette = gedeckte Farben des Farb-Systems (Primär/Sekundär +
 * Bereichs-Farben aus lib/taskicons), Weiß als Schrift.
 */
const AVATAR_COLORS = [
  "#2545d3", // Primär
  "#7763b4", // Sekundär
  "#0f766e", // Teal (Bereichs-Familie)
  "#0284c7", // Himmel
  "#5b8c4e", // Garten-Grün
  "#a97b2f", // Ocker
  "#b84a72", // Beere
  "#3e6da3", // Stahlblau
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
