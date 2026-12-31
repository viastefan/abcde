/**
 * Schicht ohne Netz (Stefan, 31.12.2026): Start, Pause, Weiter und Ende werden auf dem Gerät gemerkt und
 * mit der echten Uhrzeit nachgereicht (`api/shifts/offline`, Web `lib/offlinequeue.ts`).
 *
 * Hier nur Rechnung, ohne Speicher (Prüfung `scripts/ohne-netz-check.mjs`):
 *  - Welche Uhrzeit gilt? Die vom Tipp. Ging die Uhr des Geräts falsch, zeigt das `sentAt`, und der Server gleicht es aus.
 *  - Was ist zu alt? Nach sieben Tagen wird nichts mehr still eingetragen, dafür gibt es den Nachtrag.
 *  - Dieselbe Zeit zählt nie zweimal: ein Start mitten in einer fertigen Schicht beginnt an deren Ende.
 */
import type { Shift, ShiftStamp } from "./types";

export const OFFLINE_MAX_MS = 7 * 86_400_000;
/** So viel Abweichung ist Laufzeit im Netz, keine falsche Uhr. */
const DRIFT_FREE_MS = 90_000;
/** Bis hier gilt ein Tipp in der Zukunft noch als ungenaue Uhr. */
const FUTURE_MS = 5 * 60_000;

export const STAMP_KINDS = ["start", "pause", "resume", "stop"] as const;
export type StampKind = (typeof STAMP_KINDS)[number];

export type StampTime = { ok: true; at: string; late: boolean; driftMin?: number } | { ok: false; reason: "bad-time" | "too-old" | "future" };

/** Die echte Uhrzeit eines nachgereichten Tipps. `sentAt`: Uhr des Geräts beim Senden (freiwillig). */
export function stampTime(at: unknown, sentAt?: unknown, now = Date.now()): StampTime {
  const raw = typeof at === "string" ? Date.parse(at) : NaN;
  if (!Number.isFinite(raw)) return { ok: false, reason: "bad-time" };
  const sent = typeof sentAt === "string" ? Date.parse(sentAt) : NaN;
  const drift = Number.isFinite(sent) ? now - sent : 0;
  const wrong = Math.abs(drift) > DRIFT_FREE_MS;
  const real = wrong ? raw + drift : raw;
  if (now - real > OFFLINE_MAX_MS) return { ok: false, reason: "too-old" };
  if (real - now > FUTURE_MS) return { ok: false, reason: "future" };
  return { ok: true, at: new Date(Math.min(real, now)).toISOString(), late: now - real > 60_000, ...(wrong ? { driftMin: Math.round(-drift / 60_000) } : {}) };
}

type Span = Pick<Shift, "id" | "startAt" | "endAt">;

/** Ein Start mitten in einer fertigen Schicht beginnt an deren Ende. Davor oder danach bleibt er, wie er ist. */
export function freeStart(at: string, shifts: Span[]): string {
  let t = Date.parse(at);
  const done = shifts.filter((s) => s.endAt).sort((a, b) => a.startAt.localeCompare(b.startAt));
  for (const s of done) if (Date.parse(s.startAt) <= t && t < Date.parse(s.endAt!)) t = Date.parse(s.endAt!);
  return t === Date.parse(at) ? at : new Date(t).toISOString();
}

/** Ein nachgereichtes Ende reicht nie in die nächste Schicht derselben Person hinein. */
export function freeEnd(at: string, shift: Span, shifts: Span[]): string {
  const from = Date.parse(shift.startAt);
  let t = Date.parse(at);
  for (const s of shifts) {
    const next = Date.parse(s.startAt);
    if (s.id !== shift.id && next > from && next < t) t = next;
  }
  return t === Date.parse(at) ? at : new Date(t).toISOString();
}

/** Trägt eine Schicht diesen Tipp schon? Dann kam er bei einem früheren Versuch durch. */
export const hasStamp = (shift: Pick<Shift, "stamps">, id: unknown): boolean => typeof id === "string" && Boolean(id) && Boolean(shift.stamps?.some((s) => s.id === id));

export const cleanStampId = (id: unknown): string | undefined => (typeof id === "string" && /^[\w-]{8,64}$/.test(id) ? id : undefined);

/** Merkt sich den Tipp an der Schicht: die letzten 60 reichen, um Doppeltes zu erkennen. */
export function noteStamp(shift: Pick<Shift, "stamps">, stamp: ShiftStamp): void {
  shift.stamps = [...(shift.stamps || []), stamp].slice(-60);
}

const clock = (iso: string) => {
  const d = new Date(iso);
  const day = (x: Date) => x.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit" });
  return `${day(d) === day(new Date()) ? "" : `${day(d)} `}${d.toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" })}`;
};

/** Satz fürs Protokoll: „ohne Netz erfasst, nachgereicht um 12:30 Uhr". */
export function lateText(now: string, driftMin?: number): string {
  const uhr = driftMin ? `, Uhr des Geräts ging ${Math.abs(driftMin)} min ${driftMin > 0 ? "vor" : "nach"} und wurde ausgeglichen` : "";
  return `ohne Netz erfasst, nachgereicht um ${clock(now)} Uhr${uhr}`;
}

export const TOO_OLD = "Das ist länger als sieben Tage her. Bitte trag die Zeit nach.";
