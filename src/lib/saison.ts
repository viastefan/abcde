/**
 * Saison-Emoji für die Begrüßung (Stefan, 16.12.2026): zur Weihnachtszeit ein Nikolaus,
 * zu Ostern ein Osterhase, dazu Silvester und Halloween. Außerhalb dieser Zeiten bleibt es beim 👋.
 * Gleiche Zeiträume wie in der iOS-App (`Season` in HomeView.swift).
 */
function ostersonntag(jahr: number): Date {
  // Gaußsche Osterformel
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31);
  const tag = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(jahr, monat - 1, tag);
}

export function saisonEmoji(jetzt: Date = new Date()): string | null {
  const j = jetzt.getFullYear(), m = jetzt.getMonth() + 1, t = jetzt.getDate();
  const tag = new Date(j, m - 1, t).getTime();
  const ostern = ostersonntag(j).getTime();
  const T = 86400000;
  if (tag >= ostern - 7 * T && tag <= ostern + T) return "🐰";
  if (m === 12 && t <= 26) return "🎅";
  if ((m === 12 && t >= 27) || (m === 1 && t <= 2)) return "🎆";
  if (m === 10 && t >= 24) return "🎃";
  return null;
}
