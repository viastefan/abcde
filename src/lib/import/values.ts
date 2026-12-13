/**
 * Werte lesen (Daten-Übernahme): Datum, Uhrzeit, Zahlen, Wochentage,
 * Listen — robust gegen die Formate, die deutsche Exporte liefern.
 * Rein und ohne Abhängigkeiten (auch im Browser nutzbar).
 */

/** TT.MM.JJJJ · TT.MM.JJ · JJJJ-MM-TT · TT/MM/JJJJ · Excel-Zahl → JJJJ-MM-TT. */
export function parseDate(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = v.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);
  if (m) {
    let y = +m[3];
    if (m[3].length === 2) y += y >= 70 ? 1900 : 2000;
    return valid(y, +m[2], +m[1]);
  }
  if (/^\d{5}(\.\d+)?$/.test(v)) {
    const d = new Date(Math.round((Number(v) - 25569) * 86400000));
    return d.toISOString().slice(0, 10);
  }
  return null;
}

function valid(y: number, mo: number, d: number): string | null {
  if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** „7:00" · „07.30" · „7 Uhr" · „0730" · Excel-Bruch 0,3125 · „2026-12-15 07:00" → HH:MM. */
export function parseTime(raw: string): string | null {
  let v = raw.trim().toLowerCase().replace(/\s*uhr$/, "");
  if (!v) return null;
  const dt = v.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*$/);
  if (dt && v.includes(" ")) v = `${dt[1]}:${dt[2]}`;
  let m = v.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?$/);
  if (m) return hm(+m[1], +m[2]);
  m = v.match(/^(\d{1,2})$/);
  if (m) return hm(+m[1], 0);
  m = v.match(/^(\d{2})(\d{2})$/);
  if (m) return hm(+m[1], +m[2]);
  const frac = Number(v.replace(",", "."));
  if (Number.isFinite(frac) && frac > 0 && frac < 1) {
    const min = Math.round(frac * 1440);
    return hm(Math.floor(min / 60), min % 60);
  }
  return null;
}

function hm(h: number, m: number): string | null {
  if (h === 24 && m === 0) return "23:59";
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** „14,50" · „14.50" · „1.234,5" → Zahl. */
export function parseNumber(raw: string): number | null {
  const v = raw.trim().replace(/[€\s]/g, "");
  if (!v) return null;
  const n = Number(/,\d{1,2}$/.test(v) ? v.replace(/\./g, "").replace(",", ".") : v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Komma-, Semikolon- oder Zeilen-getrennte Liste. */
export function parseList(raw: string): string[] {
  return raw
    .split(/[;,\n|]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);
}

const DAYS: [RegExp, number][] = [
  [/^mo/, 0],
  [/^di|^tu/, 1],
  [/^mi|^we/, 2],
  [/^do|^th/, 3],
  [/^fr/, 4],
  [/^sa/, 5],
  [/^so|^su/, 6],
];

/** „Mo, Mi, Fr" · „Mo-Fr" · „täglich" · „werktags" → 0 (Mo) … 6 (So). */
export function parseWeekdays(raw: string): number[] {
  const v = raw.trim().toLowerCase();
  if (!v) return [];
  if (/taglich|täglich|jeden tag|daily/.test(v)) return [0, 1, 2, 3, 4, 5, 6];
  if (/werktag|mo\s*-\s*fr/.test(v)) return [0, 1, 2, 3, 4];
  const range = v.match(/^(\w+)\s*-\s*(\w+)$/);
  const dayOf = (s: string) => DAYS.find(([re]) => re.test(s.trim()))?.[1];
  if (range) {
    const a = dayOf(range[1]);
    const b = dayOf(range[2]);
    if (a !== undefined && b !== undefined && a <= b) return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  }
  const out = new Set<number>();
  for (const part of v.split(/[,;/ ]+/)) {
    const d = dayOf(part);
    if (d !== undefined) out.add(d);
  }
  return [...out].sort((a, b) => a - b);
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Vergleichsform für Namen (Groß/Klein, Umlaute, Leerzeichen egal). */
export function normName(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
