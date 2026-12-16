/**
 * Prüfung von Ort und Zeit (Stefan, 16.12.2026: „KI prüft Standort, protokolliert").
 *
 * Gesetz: Gerechnet wird nach festen Regeln, das Ergebnis ist ein HINWEIS.
 * Es kürzt keine Minute, sperrt niemanden und gibt nichts frei; das tut ein
 * Mensch (Art. 22 DSGVO). Die Person sieht jeden Hinweis zu sich zuerst im
 * selben Wortlaut wie die Leitung und kann ihn erklären.
 *
 * Standort: nur die Punkte, die beim Anfangen und Beenden ohnehin erfasst
 * wurden. Kein Verlauf, nichts in Pausen, nichts nach Feierabend. Heraus geht
 * nur die Entfernung zum Objekt, nie eine Koordinate.
 */
import { distanceMeters, matchSite } from "./geo";
import { berlinDateStr, berlinWallMs } from "./planist";
import { breakMsTotal, netMs, type GeoPoint, type JobSite, type ScheduleEntry, type Shift } from "./types";

export type CheckCode =
  | "ort.start.ok" | "ort.ende.ok" | "ort.start.weit" | "ort.ende.weit" | "ort.ohne" | "ort.kuenstlich"
  | "plan.ok" | "plan.ohne" | "plan.frueher" | "plan.laenger"
  | "zeit.doppelt" | "zeit.lang" | "zeit.pause" | "zeit.sprung" | "zeit.offline" | "zeit.nachtrag";
/** ok = passt, info = nur gesagt, hinweis = bitte ansehen. */
export type CheckPoint = { code: CheckCode; level: "ok" | "info" | "hinweis"; n?: number; name?: string };
export type ShiftCheck = { verdict: "passt" | "ansehen"; points: CheckPoint[] };

const PLAN_TOLERANCE_MIN = 30;
/** Ungenaue Messung zählt für die Person, höchstens 300 m. */
const slack = (g: GeoPoint) => Math.min(g.accuracy ?? 0, 300);

export function checkShift(s: Shift, ctx: { sites?: JobSite[]; plan: ScheduleEntry[]; others: Shift[] }): ShiftCheck {
  const points: CheckPoint[] = [];
  const add = (code: CheckCode, level: CheckPoint["level"], n?: number, name?: string) =>
    points.push({ code, level, ...(n !== undefined ? { n: Math.round(n) } : {}), ...(name ? { name } : {}) });
  const from = Date.parse(s.startAt);
  const to = s.endAt ? Date.parse(s.endAt) : Date.now();

  // Ort
  const site = matchSite(ctx.sites, s.label);
  const placed = site && (site.lat || site.lng) ? site : null;
  if (!s.lateEntry && !s.correctsShiftId) {
    if (!s.startGeo && !s.endGeo) add("ort.ohne", "info");
    else if (placed) {
      for (const [geo, at] of [[s.startGeo, "start"], [s.endGeo, "ende"]] as const) {
        if (!geo) continue;
        const d = distanceMeters(geo, placed);
        if (d - slack(geo) > placed.radiusM) add(`ort.${at}.weit`, "hinweis", d, placed.name);
        else add(`ort.${at}.ok`, "ok", undefined, placed.name);
      }
    }
    if (s.startGeo?.simulated || s.endGeo?.simulated) add("ort.kuenstlich", "hinweis");
  }

  // Plan
  const day = berlinDateStr(s.startAt);
  const same = (a?: string, b?: string) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
  const entry = ctx.plan
    .filter((e) => e.date === day && same(e.label || e.title, s.label))
    .sort((a, b) => Math.abs(berlinWallMs(a.date, a.startTime) - from) - Math.abs(berlinWallMs(b.date, b.startTime) - from))[0];
  if (entry) {
    const planFrom = berlinWallMs(entry.date, entry.startTime);
    let planTo = entry.endTime ? berlinWallMs(entry.date, entry.endTime) : 0;
    if (planTo && planTo <= planFrom) planTo += 86_400_000;
    const early = (planFrom - from) / 60_000;
    const over = planTo ? (to - planTo) / 60_000 : 0;
    if (early > PLAN_TOLERANCE_MIN) add("plan.frueher", "hinweis", early);
    if (over > PLAN_TOLERANCE_MIN) add("plan.laenger", "hinweis", over);
    if (early <= PLAN_TOLERANCE_MIN && over <= PLAN_TOLERANCE_MIN) add("plan.ok", "ok");
  } else if (s.label) add("plan.ohne", "info");

  // Zeit
  const others = ctx.others.filter((o) => o.id !== s.id && o.id !== s.correctsShiftId && o.correctsShiftId !== s.id && o.status === "done" && o.endAt);
  if (others.some((o) => from < Date.parse(o.endAt!) - 60_000 && Date.parse(o.startAt) < to - 60_000)) add("zeit.doppelt", "hinweis");
  const net = netMs(s) / 60_000;
  const pause = breakMsTotal(s) / 60_000;
  if (net > 600) add("zeit.lang", "hinweis", net / 60);
  const need = net > 540 ? 45 : net > 360 ? 30 : 0;
  if (pause < need) add("zeit.pause", "hinweis", need);
  // Zwei weit entfernte Orte in zu kurzer Zeit: schneller als jede Fahrt.
  const before = others.filter((o) => o.endGeo && Date.parse(o.endAt!) <= from).sort((a, b) => b.endAt!.localeCompare(a.endAt!))[0];
  if (before?.endGeo && s.startGeo) {
    const km = Math.max(0, distanceMeters(before.endGeo, s.startGeo) - slack(before.endGeo) - slack(s.startGeo)) / 1000;
    const h = Math.max(1 / 60, (from - Date.parse(before.endAt!)) / 3_600_000);
    if (km > 3 && km / h > 150) add("zeit.sprung", "hinweis", km);
  }
  if (s.offline) add("zeit.offline", "info");
  if (s.lateEntry) add("zeit.nachtrag", "info");

  return { verdict: points.some((p) => p.level === "hinweis") ? "ansehen" : "passt", points };
}

/** Deutscher Satz fürs Protokoll. Die App übersetzt die Codes selbst. */
export function checkSentence(p: CheckPoint): string {
  const n = p.n ?? 0;
  switch (p.code) {
    case "ort.start.weit": return `${n} m von ${p.name} entfernt angefangen`;
    case "ort.ende.weit": return `${n} m von ${p.name} entfernt beendet`;
    case "ort.kuenstlich": return "Gerät meldet einen künstlichen Standort";
    case "plan.frueher": return `${n} Minuten vor dem Plan angefangen`;
    case "plan.laenger": return `${n} Minuten länger als geplant`;
    case "zeit.doppelt": return "Überschneidet sich mit einer anderen Schicht";
    case "zeit.lang": return "Mehr als 10 Stunden Arbeit";
    case "zeit.pause": return `Weniger als ${n} Minuten Pause`;
    case "zeit.sprung": return `${n} km in zu kurzer Zeit seit der letzten Schicht`;
    default: return p.code;
  }
}
