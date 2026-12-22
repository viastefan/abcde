/**
 * Rate-Limit für sensible Endpunkte (Bündel 7 — Backend-Ausbau).
 *
 * Vorher: Zähler nur im Speicher EINER Server-Instanz — auf Serverless
 * (viele Instanzen) wirkungslos verteilt und bei Testläufen kumulierten
 * die Zähler falsch (viele Registrierungen von derselben IP → 429, obwohl
 * alles legitime Einzelaktionen waren).
 *
 * Jetzt: Die Zähler liegen als Datensätze in der Speicher-Schicht
 * (tmax/ratelimit/<hash>.json) und werden transaktional über updateJson
 * erhöht — damit gelten sie instanzübergreifend, sobald ein dauerhaftes
 * Backend (Blob/Datei) läuft. Im Memory-Modus bleibt es best effort pro
 * Instanz (wie bisher, ehrlich benannt). Fällt der Speicher aus, greift
 * ein In-Memory-Notfall-Zähler statt gar keiner Bremse.
 *
 * Zwei Nutzungsarten:
 *   rateLimitOk(key, max, fenster) — Versuch zählen + prüfen (Standard).
 *   rateLimitCheck + rateLimitHit  — erst nur prüfen, nur bei einem
 *     FEHLschlag zählen (Login: erfolgreiche Logins verbrauchen kein
 *     Kontingent mehr, nur Passwort-Raten wird gebremst).
 *
 * SCHIFTA_RATELIMIT_MULTIPLIER (Standard 1) skaliert alle Limits —
 * gedacht für lokale Test-Server, nicht für den Produktivbetrieb.
 */
import { createHash } from "crypto";
import { getJson, updateJson } from "./store";

type Counter = { windowStart: number; count: number };

const memoryFallback = new Map<string, Counter>();

function multiplier(): number {
  const n = Number(process.env.SCHIFTA_RATELIMIT_MULTIPLIER || "1");
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

const counterPath = (key: string) =>
  `tmax/ratelimit/${createHash("sha256").update(key).digest("hex").slice(0, 32)}.json`;

function freshCounter(counter: Counter | null, now: number, windowMs: number): Counter {
  if (!counter || now - counter.windowStart >= windowMs) return { windowStart: now, count: 0 };
  return counter;
}

function memoryCount(key: string, windowMs: number, increment: boolean): number {
  const now = Date.now();
  const current = freshCounter(memoryFallback.get(key) || null, now, windowMs);
  if (increment) current.count += 1;
  memoryFallback.set(key, current);
  return current.count;
}

/** Versuch zählen und prüfen, ob das Limit (noch) nicht erreicht ist. */
export async function rateLimitOk(key: string, max: number, windowMs: number): Promise<boolean> {
  const limit = Math.max(1, Math.round(max * multiplier()));
  const now = Date.now();
  // Zweite Bremse im Speicher der Instanz (22.12.2026): Live griff der Zähler aus der Ablage nicht
  // (44 Abfragen in Folge, nie 429), lokal mit Datei-Ablage schon. Der Zähler hier gilt zusätzlich und
  // kann nur strenger machen: Ist er über dem Limit, ist Schluss, egal was die Ablage meldet.
  if (memoryCount(key, windowMs, true) > limit) return false;
  try {
    let allowed = true;
    await updateJson<Counter>(counterPath(key), (current) => {
      const counter = freshCounter(current, now, windowMs);
      counter.count += 1;
      allowed = counter.count <= limit;
      return counter;
    });
    return allowed;
  } catch {
    return memoryCount(key, windowMs, false) <= limit;
  }
}

/** Nur prüfen (ohne zu zählen) — z. B. vor einem Login-Versuch. */
export async function rateLimitCheck(key: string, max: number, windowMs: number): Promise<boolean> {
  const limit = Math.max(1, Math.round(max * multiplier()));
  const now = Date.now();
  if (memoryCount(key, windowMs, false) >= limit) return false; // zweite Bremse, siehe rateLimitOk
  try {
    const current = await getJson<Counter>(counterPath(key));
    const counter = freshCounter(current, now, windowMs);
    return counter.count < limit;
  } catch {
    return memoryCount(key, windowMs, false) < limit;
  }
}

/** Einen Fehlschlag zählen (z. B. falsches Passwort). */
export async function rateLimitHit(key: string, windowMs: number): Promise<void> {
  const now = Date.now();
  memoryCount(key, windowMs, true); // zweite Bremse zählt immer mit
  try {
    await updateJson<Counter>(counterPath(key), (current) => {
      const counter = freshCounter(current, now, windowMs);
      counter.count += 1;
      return counter;
    });
  } catch {
    /* der Zähler im Speicher steht schon */
  }
}

/** Welches Verfahren läuft (für den Admin-Systemstatus). */
export function rateLimitMode(): { storeBacked: boolean; multiplier: number } {
  return { storeBacked: true, multiplier: multiplier() };
}

/** Client-IP aus den üblichen Proxy-Headern (Vercel setzt x-forwarded-for). */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return fwd.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unbekannt";
}
