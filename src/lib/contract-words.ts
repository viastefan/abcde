/** Kleine Helfer für Vertragstexte, ohne Speicher. */
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** „1.2.2027" wird „1. Februar 2027", sonst bleibt es, wie es ist. */
export function dateWord(v: string): string {
  const [d, m, y] = v.split(".").map(Number);
  return MONTHS[m - 1] && d && y ? `${d}. ${MONTHS[m - 1]} ${y}` : v;
}

/** Text ohne die gedruckten Unterschriftslinien am Ende. */
export function withoutSignBlock(text: string): string {
  const i = text.search(/\n\s*_{12,}\s*\n\s*Ort, Datum/);
  return i > 0 ? text.slice(0, i) : text;
}
