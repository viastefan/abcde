"use client";
import { useSyncExternalStore } from "react";
import type { Shift } from "./types";

/** Die eigene laufende Schicht für Ansichten, die sie nicht selbst laden (Objektseite: dort stand „Schicht hier starten", obwohl schon eine lief). */
let now: Shift | null = null;
const ears = new Set<() => void>();

export function noteRunning(shifts: Shift[]): void {
  const next = shifts.find((s) => s.status !== "done") || null;
  if (next?.id === now?.id && next?.status === now?.status && next?.label === now?.label) return;
  now = next;
  ears.forEach((f) => f());
}

export const useRunning = (): Shift | null => useSyncExternalStore((f) => { ears.add(f); return () => { ears.delete(f); }; }, () => now, () => null);
