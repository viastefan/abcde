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
 * Seit 22.12.2026 ohne Zähler-Datei: Live (Blob-Ablage, viele Instanzen) griff der gemeinsame
 * Zähler nicht. 40 Abfragen in Folge kamen durch, lokal sperrte derselbe Code beim 13. Versuch.
 * Lesen, erhöhen, schreiben verliert dort Schritte. Jetzt ist jeder Versuch ein eigener kleiner
 * Eintrag (tmax/ratelimit/<hash>/<zeit>-<zufall>.json), gezählt wird über die Liste der Einträge
 * im Zeitfenster. Dabei wird nichts überschrieben, also kann auch nichts verloren gehen.
 * Zusätzlich zählt jede Instanz im eigenen Speicher mit; das kann nur strenger machen.
 *
 * SCHIFTA_RATELIMIT_MULTIPLIER (Standard 1) skaliert alle Limits —
 * gedacht für lokale Test-Server, nicht für den Produktivbetrieb.
 */
import { createHash, randomBytes } from "crypto";
import { deleteJson, listPaths, putJson } from "./store";

type Counter = { windowStart: number; count: number };

const memoryFallback = new Map<string, Counter>();

function multiplier(): number {
  const n = Number(process.env.SCHIFTA_RATELIMIT_MULTIPLIER || "1");
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

const eventDir = (key: string) => `tmax/ratelimit/${createHash("sha256").update(key).digest("hex").slice(0, 32)}/`;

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

/** Zeitpunkt eines Eintrags aus seinem Namen (…/<zeit>-<zufall>.json). */
function stampOf(path: string): number {
  const n = Number((path.split("/").pop() || "").split("-")[0]);
  return Number.isFinite(n) ? n : 0;
}

/** Einträge im Zeitfenster zählen; alte räumt der Aufruf nebenbei weg (höchstens 25 je Aufruf). */
async function recentEvents(key: string, windowMs: number, now: number): Promise<number> {
  const paths = await listPaths(eventDir(key));
  const old = paths.filter((p) => stampOf(p) <= now - windowMs).slice(0, 25);
  if (old.length) void Promise.all(old.map((p) => deleteJson(p).catch(() => undefined)));
  return paths.length - paths.filter((p) => stampOf(p) <= now - windowMs).length;
}

async function addEvent(key: string, now: number): Promise<void> {
  await putJson(`${eventDir(key)}${now}-${randomBytes(4).toString("hex")}.json`, { t: now });
}

/** Versuch zählen und prüfen, ob das Limit (noch) nicht erreicht ist. */
export async function rateLimitOk(key: string, max: number, windowMs: number): Promise<boolean> {
  const limit = Math.max(1, Math.round(max * multiplier()));
  const now = Date.now();
  if (memoryCount(key, windowMs, true) > limit) return false;
  try {
    // Erst zählen, dann eintragen: über dem Limit entsteht kein weiterer Eintrag (keine Ablage voller Versuche).
    if ((await recentEvents(key, windowMs, now)) >= limit) return false;
    await addEvent(key, now);
    return true;
  } catch {
    return memoryCount(key, windowMs, false) <= limit;
  }
}

/** Nur prüfen (ohne zu zählen) — z. B. vor einem Login-Versuch. */
export async function rateLimitCheck(key: string, max: number, windowMs: number): Promise<boolean> {
  const limit = Math.max(1, Math.round(max * multiplier()));
  const now = Date.now();
  if (memoryCount(key, windowMs, false) >= limit) return false;
  try {
    return (await recentEvents(key, windowMs, now)) < limit;
  } catch {
    return memoryCount(key, windowMs, false) < limit;
  }
}

/** Einen Fehlschlag zählen (z. B. falsches Passwort). */
export async function rateLimitHit(key: string, windowMs: number): Promise<void> {
  memoryCount(key, windowMs, true);
  try {
    await addEvent(key, Date.now());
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
