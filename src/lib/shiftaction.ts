import { formatDuration, netMs } from "./types";
import { enqueueStamp } from "./offlinequeue";
import { naechsterSchlussSatz } from "./schichtende";
import type { Shift } from "./types";

/**
 * Direkte Schicht-Aktionen (Pause / Fortsetzen / Beenden) AUSSERHALB
 * der Uhr-Ansicht — für die „Laufende Schicht"-Karte auf dem Dashboard
 * (Stefan, 12.12.2026, 19:46 Uhr: Pause + Beenden direkt in der Karte,
 * ohne erst öffnen zu müssen).
 *
 * Bewusst EXAKT derselbe Ablauf wie `act()` in der Uhr-Ansicht
 * (Clock.tsx), damit es nur eine Wahrheit gibt:
 * - PATCH /api/shifts mit { id, action, geo } — KEINE Geräte-Zeit:
 *   Der Server setzt den Zeitstempel (Timer-Logik, 12.12.2026,
 *   19:26 Uhr). Geräte-Zeit gilt nur für ausdrücklich markierte
 *   Offline-Stempel der Warteschlange.
 * - Standort schnell, aber nie blockierend (max. 2,2 s warten, wie
 *   getGeoFast in der Uhr-Ansicht).
 * - Netzfehler → Stempel landet in der Offline-Warteschlange
 *   (lib/offlinequeue) und wird beim nächsten Sync nachgespielt —
 *   nie stillschweigend verloren.
 * - Erfolgreiches Beenden löst dasselbe Feierabend-Overlay aus wie
 *   in der Uhr-Ansicht („schifta:schichtende", ShiftEndOverlay).
 * - Danach „schifta:shifts-changed": Die AppShell lädt die Schichten
 *   neu — Karte, Timer und Begrüßung zeigen sofort den Server-Stand.
 */

type Geo = { lat: number; lng: number; accuracy?: number };

function getGeo(): Promise<Geo | undefined> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(undefined);
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        }),
      () => resolve(undefined),
      { enableHighAccuracy: true, timeout: 4500, maximumAge: 30000 },
    );
  });
}

/** Wie in der Uhr-Ansicht: max. 2,2 s auf GPS warten, nie blockieren. */
async function getGeoFast(maxMs = 2200): Promise<Geo | undefined> {
  return Promise.race([
    getGeo(),
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), maxMs)),
  ]);
}

/**
 * PATCH mit Zeitlimit und Wiederholung (BUG-FIX 13.12.2026, Stefan:
 * „Schicht beenden beendet nicht"): Ein kurzer Funkaussetzer beim
 * Tippen landete sofort in der Offline-Schlange. Jetzt: bis zu drei
 * Versuche (je 12 s Zeitlimit, kurze Pause dazwischen), erst dann
 * die Schlange — und die sendet die App selbst weiter (startQueueSync).
 * null = Netz nicht erreichbar.
 */
export async function patchShiftWithRetry(body: Record<string, unknown>): Promise<Response | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 12_000);
    try {
      const res = await fetch("/api/shifts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
        cache: "no-store",
      });
      // Server-Ausfall (5xx) wie Netzfehler behandeln: erneut versuchen.
      if (res.status < 500) return res;
    } catch {
      /* Netzfehler oder Zeitlimit → nächster Versuch */
    } finally {
      window.clearTimeout(timer);
    }
    await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
  }
  return null;
}

export type ShiftActionKind = "pause" | "resume" | "stop";
export type ShiftActionResult =
  | { ok: true; offline: boolean }
  | { ok: false; error: string };

export async function runShiftAction(
  shift: Shift,
  kind: ShiftActionKind,
  earlyReason?: string,
): Promise<ShiftActionResult> {
  // Pause/Weiter sofort (max. 0,4 s Standort), Stopp wie bisher bis 2,2 s.
  const geo = kind === "stop" ? await getGeoFast() : await getGeoFast(400);
  const res = await patchShiftWithRetry({ id: shift.id, action: kind, geo, ...(earlyReason ? { earlyReason } : {}) });

  if (!res) {
    // Offline: Stempel in die Warteschlange — Sync folgt automatisch
    // (flushQueue in der Uhr-Ansicht / beim nächsten Öffnen).
    enqueueStamp({ kind, at: new Date().toISOString(), geo, earlyReason, shiftId: shift.id });
    if (kind === "stop") {
      window.dispatchEvent(
        new CustomEvent("schifta:schichtende", {
          detail: { satz: naechsterSchlussSatz(), offline: true },
        }),
      );
    }
    window.dispatchEvent(new Event("schifta:shifts-changed"));
    return { ok: true, offline: true };
  }

  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    return { ok: false, error: data?.error || "Fehlgeschlagen — bitte erneut versuchen." };
  }

  if (kind === "stop") {
    // Feierabend-Pop-up wie in der Uhr-Ansicht (ShiftEndOverlay).
    const data = (await res.json().catch(() => null)) as { seal?: { no: number; checksum: string }; shift?: Shift } | null;
    window.dispatchEvent(
      new CustomEvent("schifta:schichtende", {
        detail: { satz: naechsterSchlussSatz(), offline: false, dur: formatDuration(netMs(data?.shift || shift)), where: shift.label || undefined, seal: data?.seal },
      }),
    );
  }
  window.dispatchEvent(new Event("schifta:shifts-changed"));
  return { ok: true, offline: false };
}
