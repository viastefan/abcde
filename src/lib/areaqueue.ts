/**
 * Offline-Warteschlange für das Bereichs-Sheet (13.12.2026): Fotos,
 * Notizen und „Erledigt"-Meldungen, die ohne Netz entstehen, landen
 * mit ihrer Geräte-Zeit (`at`) hier und gehen in Reihenfolge an
 * PATCH /api/tasks, sobald die Verbindung zurück ist. Der Server
 * übernimmt die Geräte-Zeit und markiert den Eintrag als „offline".
 * Wie die Schicht-Schlange (lib/offlinequeue.ts): sichtbar, nie still.
 */

export type QueuedAreaAction = { qid: string; body: Record<string, unknown> };

const KEY = "schifta:offline-area";
export const AREA_QUEUE_EVENT = "schifta:area-queue";

export function loadAreaQueue(): QueuedAreaAction[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.qid === "string" && e.body) : [];
  } catch {
    return [];
  }
}

function save(queue: QueuedAreaAction[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(queue));
    window.dispatchEvent(new CustomEvent(AREA_QUEUE_EVENT, { detail: { count: queue.length } }));
    return true;
  } catch {
    // Speicher voll (große Fotos): ehrlich melden statt still verlieren.
    return false;
  }
}

/** Eintrag merken. Gibt false zurück, wenn das Gerät ihn nicht speichern kann. */
export function enqueueAreaAction(body: Record<string, unknown>): boolean {
  const entry: QueuedAreaAction = {
    qid: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    body: { ...body, at: body.at || new Date().toISOString() },
  };
  return save([...loadAreaQueue(), entry]);
}

let flushing = false;

/** Schlange abspielen; bleibt bei einem Netzfehler stehen und versucht es später. */
export async function flushAreaQueue(): Promise<number> {
  if (flushing || typeof window === "undefined" || !navigator.onLine) return 0;
  flushing = true;
  let sent = 0;
  try {
    let queue = loadAreaQueue();
    while (queue.length > 0) {
      const [head, ...rest] = queue;
      const res = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(head.body),
      }).catch(() => null);
      if (!res) break; // weiter offline
      // Auch eine Absage (z. B. Aufgabe gelöscht) entfernt den Eintrag —
      // sonst hinge die Schlange für immer.
      queue = rest;
      save(queue);
      sent++;
    }
  } finally {
    flushing = false;
  }
  if (sent > 0) window.dispatchEvent(new CustomEvent("schifta:tasks-changed"));
  return sent;
}

let wired = false;
/** Einmal pro Seite: beim Zurückkommen des Netzes abspielen. */
export function wireAreaQueue(): void {
  if (wired || typeof window === "undefined") return;
  wired = true;
  window.addEventListener("online", () => void flushAreaQueue());
  void flushAreaQueue();
}
