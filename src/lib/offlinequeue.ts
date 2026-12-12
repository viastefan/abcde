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

/**
 * Schlange der Reihe nach an die API spielen. Netzfehler stoppt den
 * Lauf (Rest bleibt liegen); ein 404 bei einer Folge-Aktion verwirft
 * nur diesen Eintrag (die Schicht existiert nicht mehr). Ein 409 beim
 * Start bedeutet: Der Start kam bei einem früheren Versuch schon
 * durch — die laufende Schicht wird übernommen.
 */
export async function flushQueue(): Promise<{ flushed: number; remaining: number }> {
  if (flushing) return { flushed: 0, remaining: loadQueue().length };
  const queue = loadQueue();
  if (!queue.length) return { flushed: 0, remaining: 0 };
  flushing = true;
  const idMap = new Map<string, string>();
  const rest: QueuedStamp[] = [];
  let flushed = 0;
  let blocked = false;
  try {
    for (const entry of queue) {
      if (blocked) {
        rest.push(entry);
        continue;
      }
      try {
        if (entry.kind === "start") {
          const res = await fetch("/api/shifts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ geo: entry.geo, label: entry.label, clientAt: entry.at, offlineCapture: true }),
          });
          if (res.status === 409) {
            const listRes = await fetch("/api/shifts", { cache: "no-store" });
            const list = listRes.ok ? await listRes.json().catch(() => ({})) : {};
            const running = (list.shifts || []).find(
              (s: { status: string }) => s.status === "running" || s.status === "paused",
            );
            if (running?.id) {
              idMap.set(entry.qid, running.id);
              flushed += 1;
              continue;
            }
            rest.push(entry);
            blocked = true;
            continue;
          }
          if (!res.ok) {
            rest.push(entry);
            blocked = true;
            continue;
          }
          const data = await res.json().catch(() => ({}));
          if (data.shift?.id) idMap.set(entry.qid, data.shift.id);
          flushed += 1;
        } else {
          const targetId = entry.shiftId || (entry.startQid ? idMap.get(entry.startQid) : undefined);
          if (!targetId) {
            rest.push(entry);
            blocked = true;
            continue;
          }
          const res = await fetch("/api/shifts", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: targetId, action: entry.kind, geo: entry.geo, clientAt: entry.at, offlineCapture: true }),
          });
          if (!res.ok && res.status !== 404) {
            rest.push(entry);
            blocked = true;
            continue;
          }
          flushed += 1;
        }
      } catch {
        rest.push(entry);
        blocked = true;
      }
    }
  } finally {
    flushing = false;
  }
  saveQueue(rest);
  return { flushed, remaining: rest.length };
}
