/**
 * Feiertage und besondere Tage (Bayern, berechnet) — ohne Server-Importe, damit
 * Kalender (Client) und Lohn (Server) dieselbe Quelle nutzen.
 */

function easterSunday(year: number): { m: number; d: number } {
  // Gaußsche Osterformel (Computus).
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = März, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { m: month, d: day };
}

export function addDaysStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

const holidayCache = new Map<number, Map<string, string>>();

/** Gesetzliche Feiertage Bayerns als Map Datum → Name (berechnet). */
export function germanHolidays(year: number): Map<string, string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;
  const map = new Map<string, string>();
  const fixed: [string, string][] = [
    [`${year}-01-01`, "Neujahr"],
    [`${year}-01-06`, "Heilige Drei Könige"],
    [`${year}-05-01`, "Tag der Arbeit"],
    [`${year}-08-15`, "Mariä Himmelfahrt"],
    [`${year}-10-03`, "Tag der Deutschen Einheit"],
    [`${year}-11-01`, "Allerheiligen"],
    [`${year}-12-25`, "1. Weihnachtstag"],
    [`${year}-12-26`, "2. Weihnachtstag"],
  ];
  for (const [date, name] of fixed) map.set(date, name);
  const easter = easterSunday(year);
  const easterStr = `${year}-${String(easter.m).padStart(2, "0")}-${String(easter.d).padStart(2, "0")}`;
  map.set(addDaysStr(easterStr, -2), "Karfreitag");
  map.set(addDaysStr(easterStr, 1), "Ostermontag");
  map.set(addDaysStr(easterStr, 39), "Christi Himmelfahrt");
  map.set(addDaysStr(easterStr, 50), "Pfingstmontag");
  map.set(addDaysStr(easterStr, 60), "Fronleichnam");
  holidayCache.set(year, map);
  return map;
}


/** Bekannte Tage ohne gesetzlichen Feiertag (Kalender-Hinweis, kein Zuschlag). */
const specialCache = new Map<number, Map<string, string>>();
export function specialDays(year: number): Map<string, string> {
  const cached = specialCache.get(year);
  if (cached) return cached;
  const map = new Map<string, string>();
  const put = (d: string, n: string) => map.set(d, n);
  put(`${year}-02-14`, "Valentinstag");
  put(`${year}-12-06`, "Nikolaus");
  put(`${year}-12-24`, "Heiligabend");
  put(`${year}-12-31`, "Silvester");
  const easter = easterSunday(year);
  const e = `${year}-${String(easter.m).padStart(2, "0")}-${String(easter.d).padStart(2, "0")}`;
  put(addDaysStr(e, -48), "Rosenmontag");
  put(addDaysStr(e, -47), "Faschingsdienstag");
  put(addDaysStr(e, -46), "Aschermittwoch");
  put(addDaysStr(e, -3), "Gründonnerstag");
  put(e, "Ostersonntag");
  put(addDaysStr(e, 49), "Pfingstsonntag");
  // Muttertag: zweiter Sonntag im Mai
  const may1 = new Date(Date.UTC(year, 4, 1)).getUTCDay();
  put(`${year}-05-${String(1 + ((7 - may1) % 7) + 7).padStart(2, "0")}`, "Muttertag");
  // Advent: die vier Sonntage vor dem 25.12.
  const xmas = new Date(Date.UTC(year, 11, 25)).getUTCDay();
  const fourth = 25 - (xmas === 0 ? 7 : xmas);
  for (let i = 0; i < 4; i++) put(`${year}-12-${String(fourth - 7 * i).padStart(2, "0")}`, `${4 - i}. Advent`);
  specialCache.set(year, map);
  return map;
}

/** Name des Tages (Feiertag zuerst, sonst besonderer Tag) — oder null. */
export function dayNote(date: string): { name: string; holiday: boolean } | null {
  const y = Number(date.slice(0, 4));
  const h = germanHolidays(y).get(date);
  if (h) return { name: h, holiday: true };
  const s = specialDays(y).get(date);
  return s ? { name: s, holiday: false } : null;
}
