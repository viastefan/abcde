"use client";

import { useEffect, useReducer } from "react";
import { taskProgress, type Task } from "./types";
import { enqueueAreaAction } from "./areaqueue";

/**
 * Aufgabe direkt in der Zeile abhaken (14.12.2026). EINE Quelle für
 * Dashboard und Aufgaben-Seite: ein Häkchen setzt alle offenen
 * Bereiche über dieselbe Server-Aktion wie das Bereichs-Sheet
 * (PATCH /api/tasks, action "toggle"), ohne Netz über dieselbe
 * Offline-Schlange (lib/areaqueue). Bis der Server antwortet, gilt
 * der gewünschte Stand sofort überall (optimistisch), danach laden
 * alle Listen über „schifta:tasks-changed" neu.
 */

const EVENT = "schifta:task-check";
const pending = new Map<string, boolean>();

function emit() {
  window.dispatchEvent(new CustomEvent(EVENT));
}

/** Aufgabe mit dem gewünschten Stand überlagern, solange der Server noch nicht nachgezogen hat. */
export function withCheck(task: Task): Task {
  const want = pending.get(task.id);
  if (want === undefined) return task;
  if (taskProgress(task).complete === want) {
    pending.delete(task.id);
    return task;
  }
  return { ...task, areas: task.areas.map((a) => ({ ...a, done: want })) };
}

/** Listen rendern neu, sobald irgendwo abgehakt wird. */
export function useTaskChecks(): (t: Task) => Task {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    window.addEventListener(EVENT, bump);
    return () => window.removeEventListener(EVENT, bump);
  }, []);
  return withCheck;
}

export type CheckResult = "ok" | "queued" | "error";

/** Alle Bereiche auf `done` setzen. Nur Bereiche, die noch nicht so stehen. */
export async function checkTask(task: Task, done: boolean): Promise<CheckResult> {
  const areas = task.areas.filter((a) => a.done !== done);
  if (areas.length === 0) return "ok";
  pending.set(task.id, done);
  emit();
  let queued = false;
  for (const a of areas) {
    const body = { id: task.id, action: "toggle", areaId: a.id, done };
    let res: Response | null = null;
    if (navigator.onLine) {
      res = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).catch(() => null);
    }
    if (!res) {
      if (enqueueAreaAction(body)) {
        queued = true;
        continue;
      }
      pending.delete(task.id);
      emit();
      return "error";
    }
    if (!res.ok) {
      pending.delete(task.id);
      emit();
      window.dispatchEvent(new Event("schifta:tasks-changed"));
      return "error";
    }
  }
  // Offline bleibt der Wunsch-Stand stehen, bis die Schlange raus ist.
  if (!queued) window.dispatchEvent(new Event("schifta:tasks-changed"));
  return queued ? "queued" : "ok";
}
