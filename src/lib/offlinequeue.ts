/**
 * Offline-Start-Warteschlange (Phase H): Fällt beim Schichtstart das Netz
 * aus, landet der Start mit seiner Geräte-Zeit in dieser lokalen
 * Schlange (localStorage) — sichtbar gezählt, nie stillschweigend.
 * Sobald die Verbindung zurück ist, spielt `flushQueue` die Einträge
 * in Reihenfolge an die API; der Server übernimmt die Geräte-Zeit und
 * markiert die Schicht ehrlich als „offline erfasst".
 *
 * Verkettete Aktionen (Start → Pause → Stopp ohne Netz) hängen über
 * `startQid` an ihrem Start-Eintrag und werden beim Sync auf die echte
 * Schicht-ID umgehängt.
 */

export type StampKind = "start" | "pause" | "resume" | "stop";

export type QueuedStamp = {
  qid: string;
  kind: StampKind;
  /** Geräte-Zeit des Starts (ISO). */
  at: string;
  label?: string;
  geo?: { lat: number; lng: number; accuracy?: number };
  /** Server-Schicht-ID, wenn die Schicht schon auf dem Server existiert. */
  shiftId?: string;
  /** qid des Start-Eintrags, wenn die Schicht offline begonnen hat. */
  startQid?: string;
  /** Warum früher als geplant beendet wurde (EndClock). */
  earlyReason?: string;
};

const KEY = "schifta:offline-stamps";
export const OFFLINE_QUEUE_EVENT = "schifta:offline-queue";

function newQid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadQueue(): QueuedStamp[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.qid === "string" && typeof e.kind === "string") : [];
  } catch {
    return [];
  }
}

export function saveQueue(queue: QueuedStamp[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(queue));
  } catch {
    /* Speicher voll/blockiert — der Zähler im UI zeigt dann 0; kein Fake. */
  }
  window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT, { detail: { count: queue.length } }));
}

export function enqueueStamp(stamp: Omit<QueuedStamp, "qid">): QueuedStamp {
  const entry: QueuedStamp = { ...stamp, qid: newQid() };
  saveQueue([...loadQueue(), entry]);
  return entry;
}

let flushing = false;

/** Fehler, bei denen ein erneuter Versuch nichts ändert: Der Server hat
 *  den Eintrag endgültig beantwortet (Schicht weg, schon beendet, Aktion
 *  passt nicht mehr). Solche Einträge werden verworfen statt die Schlange
 *  für immer zu blockieren (BUG-FIX 13.12.2026, Stefan: „Schicht beenden
 *  beendet nicht und kommt nicht beim Admin an" — ein einziger alter,
 *  abgelehnter Stempel hielt jeden späteren Stopp auf dem Gerät fest). */
const isFinal = (status: number) => status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;

/**
 * Schlange der Reihe nach an die API spielen. Netzfehler, 5xx oder
 * fehlende Anmeldung stoppen den Lauf (Rest bleibt liegen und wird
 * später erneut gesendet). Endgültige Antworten (4xx) verwerfen nur
 * diesen Eintrag. Ein 409 beim Start bedeutet: Der Start kam bei einem
 * früheren Versuch schon durch — die laufende Schicht wird übernommen.
 */
export async function flushQueue(): Promise<{ flushed: number; remaining: number }> {
  if (flushing) return { flushed: 0, remaining: loadQueue().length };
  const queue = loadQueue();
  if (!queue.length) return { flushed: 0, remaining: 0 };
  flushing = true;
  const idMap = new Map<string, string>();
  const dropped = new Set<string>();
  const done = new Set<string>();
  let flushed = 0;
  try {
    for (const entry of queue) {
      try {
        if (entry.kind === "start") {
          const res = await fetch("/api/shifts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ geo: entry.geo, label: entry.label, clientAt: entry.at, offlineCapture: true, stampId: entry.qid, sentAt: new Date().toISOString() }),
          });
          if (res.status === 409) {
            const listRes = await fetch("/api/shifts", { cache: "no-store" });
            const list = listRes.ok ? await listRes.json().catch(() => ({})) : {};
            const running = (list.shifts || []).find(
              (s: { status: string }) => s.status === "running" || s.status === "paused",
            );
            if (running?.id) idMap.set(entry.qid, running.id);
            else dropped.add(entry.qid);
            done.add(entry.qid);
            flushed += 1;
            continue;
          }
          if (!res.ok) {
            if (isFinal(res.status)) {
              dropped.add(entry.qid);
              done.add(entry.qid);
              continue;
            }
            break;
          }
          const data = await res.json().catch(() => ({}));
          if (data.shift?.id) idMap.set(entry.qid, data.shift.id);
          done.add(entry.qid);
          flushed += 1;
        } else {
          if (entry.startQid && dropped.has(entry.startQid)) {
            // Der zugehörige Start wurde verworfen — Folge-Aktion auch.
            done.add(entry.qid);
            continue;
          }
          const targetId = entry.shiftId || (entry.startQid ? idMap.get(entry.startQid) : undefined);
          if (!targetId) {
            // Start noch nicht gesendet (liegt weiter hinten/blockiert).
            break;
          }
          const res = await fetch("/api/shifts", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: targetId, action: entry.kind, geo: entry.geo, ...(entry.earlyReason ? { earlyReason: entry.earlyReason } : {}), clientAt: entry.at, offlineCapture: true, stampId: entry.qid, sentAt: new Date().toISOString() }),
          });
          if (!res.ok && !isFinal(res.status)) break;
          done.add(entry.qid);
          flushed += 1;
        }
      } catch {
        break;
      }
    }
  } finally {
    flushing = false;
  }
  // Nur Erledigtes entfernen; was in der Zwischenzeit neu dazukam, bleibt.
  // Folge-Einträge eines gesendeten Offline-Starts bekommen die echte ID.
  const rest = loadQueue()
    .filter((e) => !done.has(e.qid))
    .map((e) => (e.startQid && idMap.has(e.startQid) ? { ...e, shiftId: idMap.get(e.startQid), startQid: undefined } : e));
  saveQueue(rest);
  if (flushed > 0) window.dispatchEvent(new Event("schifta:shifts-changed"));
  return { flushed, remaining: rest.length };
}

let syncStarted = false;

/**
 * Hintergrund-Sync für die ganze App (nicht nur die Uhr-Ansicht):
 * sendet die Schlange beim Start, wenn das Netz zurückkommt, wenn die
 * App wieder sichtbar wird und alle 20 s, solange etwas wartet.
 */
export function startQueueSync(): void {
  if (syncStarted || typeof window === "undefined") return;
  syncStarted = true;
  const run = () => {
    if (loadQueue().length) void flushQueue();
  };
  run();
  window.addEventListener("online", run);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") run();
  });
  // Neuer Eintrag → nach kurzer Pause sofort erneut versuchen (nur bei
  // Zuwachs, sonst würde das Speichern nach jedem Sync erneut auslösen).
  let lastCount = loadQueue().length;
  window.addEventListener(OFFLINE_QUEUE_EVENT, (e) => {
    const count = (e as CustomEvent<{ count?: number }>).detail?.count ?? loadQueue().length;
    if (count > lastCount) window.setTimeout(run, 1500);
    lastCount = count;
  });
  window.setInterval(run, 20_000);
}
