/**
 * Feiertage in Deutschland, Österreich und der Schweiz, je Region berechnet.
 * Ohne Server-Importe, damit Kalender (Client) und Lohn (Server) dieselbe
 * Quelle nutzen.
 */
import { activeRegion, baseState, type Country, type Region } from "./region";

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

const holidayCache = new Map<string, Map<string, string>>();

/**
 * Wer feiert was? Fehlt die Liste, gilt der Tag im ganzen Land.
 * DE: Feiertagsgesetze der Länder. AT: § 7 Arbeitsruhegesetz. CH: 1. August und
 * die Tage, die die Kantone nach Art. 20a ArG den Sonntagen gleichstellen
 * (SECO, Anhang Feiertage Schweiz, Stand 12.12.2024; geprüft 31.12.2026).
 * Einzelne Gemeinden weichen ab. `nurMontag`: hier gilt der Tag nur, wenn er
 * auf einen Montag fällt (Neuenburg, 2. Januar und Stephanstag).
 */
type Rule = [when: string | number, name: string, states?: string, nurMontag?: string];
const DAYS: Record<Country, Rule[]> = {
  DE: [
    ["01-01", "Neujahr"], ["01-06", "Heilige Drei Könige", "BW BY ST"], ["03-08", "Internationaler Frauentag", "BE MV"],
    [-2, "Karfreitag"], [0, "Ostersonntag", "BB"], [1, "Ostermontag"], ["05-01", "Tag der Arbeit"], [39, "Christi Himmelfahrt"], [49, "Pfingstsonntag", "BB"], [50, "Pfingstmontag"],
    [60, "Fronleichnam", "BW BY HE NW RP SL"], ["08-08", "Augsburger Friedensfest", "BY-A"], ["08-15", "Mariä Himmelfahrt", "BY BY-A SL"], ["09-20", "Weltkindertag", "TH"], ["10-03", "Tag der Deutschen Einheit"],
    ["10-31", "Reformationstag", "BB HB HH MV NI SN ST SH TH"], ["11-01", "Allerheiligen", "BW BY NW RP SL"], ["bettag", "Buß- und Bettag", "SN"],
    ["12-25", "1. Weihnachtstag"], ["12-26", "2. Weihnachtstag"],
  ],
  AT: [
    ["01-01", "Neujahr"], ["01-06", "Heilige Drei Könige"], [1, "Ostermontag"], ["05-01", "Staatsfeiertag"], [39, "Christi Himmelfahrt"], [50, "Pfingstmontag"], [60, "Fronleichnam"],
    ["08-15", "Mariä Himmelfahrt"], ["10-26", "Nationalfeiertag"], ["11-01", "Allerheiligen"], ["12-08", "Mariä Empfängnis"], ["12-25", "Christtag"], ["12-26", "Stefanitag"],
  ],
  CH: [
    ["01-01", "Neujahr"], ["01-02", "Berchtoldstag", "AG BE FR NE TG VD", "NE"], ["01-06", "Heilige Drei Könige", "TI"], ["03-01", "Ausrufung der Republik", "NE"],
    ["03-19", "Josefstag", "SZ VS"], ["fahrt", "Näfelser Fahrt", "GL"], [-2, "Karfreitag", "AG AI AR BE BL BS FR GE GL GR JU LU NE NW OW SG SH SO SZ TG UR VD ZG ZH"],
    [1, "Ostermontag", "AG AI AR BE BL BS FR GE GL GR JU SG SH TG TI VD ZH"], ["05-01", "Tag der Arbeit", "BL BS JU NE SH SO ZH"], [39, "Auffahrt"],
    [50, "Pfingstmontag", "AG AI AR BE BL BS FR GE GR JU SG SH TG VD ZH"], [60, "Fronleichnam", "AG AI FR JU LU NW OW SO SZ UR VS ZG"], ["08-01", "Bundesfeiertag"],
    ["08-15", "Mariä Himmelfahrt", "AG FR LU NW OW SO SZ TI UR VS ZG"], ["genferbettag", "Genfer Bettag", "GE"], ["bettagsmontag", "Bettagsmontag", "VD"], ["11-01", "Allerheiligen", "AG FR GL LU NW OW SG SO SZ TI UR VS ZG"], ["12-08", "Mariä Empfängnis", "AG FR NW OW UR VS ZG"],
    ["12-25", "Weihnachtstag"], ["12-26", "Stephanstag", "AG AI AR BE BL BS FR GL GR LU NE SG SH TG TI ZH", "NE"], ["12-31", "Wiederherstellung der Republik", "GE"],
  ],
};

/** Wochentag eines Datums, 0 = Sonntag. */
const wochentag = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

/** Bewegliche Tage, die nicht an Ostern hängen. */
const BEWEGLICH: Record<string, (year: number, ostern: string) => string> = {
  // Mittwoch vor dem 23. November.
  bettag: (y) => addDaysStr(`${y}-11-22`, -((wochentag(`${y}-11-22`) + 4) % 7)),
  // Glarus: erster Donnerstag im April, in der Karwoche eine Woche später.
  fahrt: (y, ostern) => {
    const d = addDaysStr(`${y}-04-01`, (11 - wochentag(`${y}-04-01`)) % 7);
    return d === addDaysStr(ostern, -3) ? addDaysStr(d, 7) : d;
  },
  // Genf: Donnerstag nach dem ersten Sonntag im September.
  genferbettag: (y) => addDaysStr(`${y}-09-01`, ((7 - wochentag(`${y}-09-01`)) % 7) + 4),
  // Waadt: Montag nach dem dritten Sonntag im September.
  bettagsmontag: (y) => addDaysStr(`${y}-09-01`, ((7 - wochentag(`${y}-09-01`)) % 7) + 15),
};

/** Gesetzliche Feiertage einer Region als Map Datum → Name (berechnet). */
export function holidaysOf(year: number, region: Region): Map<string, string> {
  const key = `${region.country}-${region.state}-${year}`;
  const cached = holidayCache.get(key);
  if (cached) return cached;
  const easter = easterSunday(year);
  const e = `${year}-${String(easter.m).padStart(2, "0")}-${String(easter.d).padStart(2, "0")}`;
  const list: [string, string][] = [];
  for (const [when, name, states, nurMontag] of DAYS[region.country]) {
    // Steht der Ort selbst in der Liste oder gehört er zu einem Land darin. „BY-N" ist Bayern ohne Mariä Himmelfahrt.
    if (states && !states.split(" ").some((s) => s === region.state || s === baseState(region.state))) continue;
    if (region.state === "BY-N" && when === "08-15") continue;
    const date = typeof when === "number" ? addDaysStr(e, when) : BEWEGLICH[when]?.(year, e) ?? `${year}-${when}`;
    if (nurMontag?.split(" ").includes(baseState(region.state)) && wochentag(date) !== 1) continue;
    list.push([date, name]);
  }
  const map = new Map(list.sort((a, b) => a[0].localeCompare(b[0])));
  holidayCache.set(key, map);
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

/** Name des Tages in der Region der Firma (Feiertag zuerst, sonst besonderer Tag) oder null. */
export function dayNote(date: string, region: Region = activeRegion()): { name: string; holiday: boolean } | null {
  const y = Number(date.slice(0, 4));
  const h = holidaysOf(y, region).get(date);
  if (h) return { name: h, holiday: true };
  const s = specialDays(y).get(date);
  return s ? { name: s, holiday: false } : null;
}
