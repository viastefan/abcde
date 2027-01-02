/**
 * Wetter für Nello und die verbundene KI (Stefan, 01.01.2027, 13:42: „Scheint heute die Sonne in Simbach?"). Quelle: MET Norway, frei
 * auch für Firmen (CC BY 4.0), ohne Schlüssel. Abgefragt wird nur der Ort auf zwei Nachkommastellen, nie eine Person.
 */
import { findAddresses } from "./geocode";

type Step = { time: string; data: { instant: { details: { air_temperature?: number; wind_speed?: number } }; next_1_hours?: Next; next_6_hours?: Next } };
type Next = { summary: { symbol_code: string }; details?: { precipitation_amount?: number } };
const BASE = process.env.WETTER_BASE || "https://api.met.no";
const kept = new Map<string, { at: number; steps: Step[] }>();

/** Aus dem Zeichen des Dienstes ein Wort. */
export function sky(code = ""): string {
  const c = code.replace(/_(day|night|polartwilight)$/, "");
  const dark = /_night$/.test(code);
  if (/thunder/.test(c)) return "Gewitter";
  if (/sleet/.test(c)) return "Schneeregen";
  if (/snow/.test(c)) return /light/.test(c) ? "leichter Schnee" : "Schnee";
  if (/rain/.test(c)) return /showers/.test(c) ? "Schauer" : /light/.test(c) ? "leichter Regen" : "Regen";
  return ({ clearsky: dark ? "klar" : "sonnig", fair: dark ? "fast klar" : "meist sonnig", partlycloudy: "teils sonnig, teils bewölkt", cloudy: "bewölkt", fog: "Nebel" } as Record<string, string>)[c] || "wechselhaft";
}

const local = (iso: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
};

export async function weather(opts: { place?: string; lat?: number; lng?: number }): Promise<{ error: string } | { ort: string; jetzt: unknown; tage: unknown[]; quelle: string }> {
  let { lat, lng } = opts, name = opts.place || "";
  if (lat === undefined || lng === undefined) {
    if (!name) return { error: "Für welchen Ort? Nenn kurz die Stadt." };
    const hit = (await findAddresses(name, null, 1).catch(() => []))[0];
    if (!hit) return { error: `Den Ort „${name}" finde ich nicht.` };
    lat = hit.lat; lng = hit.lng; name = hit.city || hit.name || hit.label;
  }
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  let steps = kept.get(key);
  if (!steps || Date.now() - steps.at > 30 * 60_000) {
    const res = await fetch(`${BASE}/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(2)}&lon=${lng.toFixed(2)}`, { headers: { "User-Agent": "Stundello/1.0 info@stundello.com" }, signal: AbortSignal.timeout(6000) }).catch(() => null);
    const list = res?.ok ? ((await res.json().catch(() => null)) as { properties?: { timeseries?: Step[] } } | null)?.properties?.timeseries : null;
    if (!list?.length) return { error: "Das Wetter ist gerade nicht erreichbar." };
    steps = { at: Date.now(), steps: list };
    if (kept.size > 200) kept.clear();
    kept.set(key, steps);
  }
  const all = steps.steps, now = [...all].reverse().find((s) => Date.parse(s.time) <= Date.now()) || all[0];
  const days = new Map<string, Step[]>();
  for (const s of all) { const d = local(s.time).date; days.set(d, [...(days.get(d) || []), s]); }
  const part = (list: Step[], from: number, to: number) => { const s = list.filter((x) => { const h = local(x.time).hour; return h >= from && h < to; }).map((x) => x.data.next_1_hours || x.data.next_6_hours).filter(Boolean) as Next[]; return s.length ? sky(s[Math.floor(s.length / 2)].summary.symbol_code) : undefined; };
  return {
    ort: name,
    jetzt: { temperatur: Math.round(now.data.instant.details.air_temperature ?? 0), himmel: sky((now.data.next_1_hours || now.data.next_6_hours)?.summary.symbol_code), windKmh: Math.round((now.data.instant.details.wind_speed ?? 0) * 3.6) },
    tage: [...days.entries()].slice(0, 7).map(([tag, list]) => {
      const t = list.map((s) => s.data.instant.details.air_temperature).filter((v): v is number => typeof v === "number");
      const regen = list.reduce((n, s) => n + (s.data.next_1_hours?.details?.precipitation_amount ?? (local(s.time).hour % 6 === 0 && !s.data.next_1_hours ? s.data.next_6_hours?.details?.precipitation_amount ?? 0 : 0)), 0);
      // Für die Warnlage beim Planen und Absagen: stärkster Wind des Tages und was davon als Schnee fällt.
      const wind = Math.max(0, ...list.map((s) => s.data.instant.details.wind_speed ?? 0)) * 3.6;
      const amount = (s: Step) => s.data.next_1_hours?.details?.precipitation_amount ?? (local(s.time).hour % 6 === 0 && !s.data.next_1_hours ? s.data.next_6_hours?.details?.precipitation_amount ?? 0 : 0);
      const schnee = list.filter((s) => /snow|sleet/.test((s.data.next_1_hours || s.data.next_6_hours)?.summary.symbol_code || "")).reduce((n, s) => n + amount(s), 0);
      return { tag, von: Math.round(Math.min(...t)), bis: Math.round(Math.max(...t)), vormittag: part(list, 7, 12), nachmittag: part(list, 12, 18), abend: part(list, 18, 23), regenMm: Math.round(regen * 10) / 10, windKmh: Math.round(wind), schneeMm: Math.round(schnee * 10) / 10 };
    }),
    quelle: "MET Norway",
  };
}

/* ── Warnlage für die Planung (Stefan, 02.01.2027: „falls wegen Unwetter, Schnee etc. verhindert") ─────────────── */

export type WetterTag = { tag: string; von?: number; bis?: number; vormittag?: string; nachmittag?: string; abend?: string; regenMm?: number; windKmh?: number; schneeMm?: number };
export type Warnung = { tag: string; art: "sturm" | "schnee" | "glaette" | "gewitter"; text: string };

/**
 * Feste Schwellen, kein Sprachmodell: Sturm ab 50 km/h im Mittel (Böen liegen dann deutlich darüber), starker Schnee ab 5 mm Niederschlag als
 * Schnee am Tag (rund 5 cm Neuschnee), Glätte bei Regen oder Schneeregen und Frost, dazu Gewitter. Nello sagt es nur als Hinweis: ob ein
 * Einsatz ausfällt, entscheidet immer die Leitung.
 */
export function warnung(t: WetterTag): Warnung | null {
  const sky = [t.vormittag, t.nachmittag, t.abend].filter(Boolean).join(" ");
  if ((t.windKmh ?? 0) >= 50) return { tag: t.tag, art: "sturm", text: "Sturm gemeldet" };
  if ((t.schneeMm ?? 0) >= 5) return { tag: t.tag, art: "schnee", text: "starker Schnee gemeldet" };
  if ((t.von ?? 5) <= 0 && ((t.regenMm ?? 0) - (t.schneeMm ?? 0) >= 1 || /Schneeregen/.test(sky))) return { tag: t.tag, art: "glaette", text: "Glätte möglich" };
  if (/Gewitter/.test(sky)) return { tag: t.tag, art: "gewitter", text: "Gewitter gemeldet" };
  return null;
}

/** Warnungen an einem Ort für bestimmte Tage. Wartet höchstens `waitMs`: das Wetter darf die Planung nie aufhalten. */
export async function warnungen(ort: { lat: number; lng: number; name?: string }, days: string[], waitMs = 2500): Promise<Warnung[]> {
  if (!ort.lat || !ort.lng || !days.length) return [];
  const w = await Promise.race([weather({ place: ort.name, lat: ort.lat, lng: ort.lng }).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), waitMs))]);
  if (!w || "error" in w) return [];
  return (w.tage as WetterTag[]).filter((t) => days.includes(t.tag)).map(warnung).filter((x): x is Warnung => Boolean(x));
}
