"use client";
/**
 * Admin-Ring (Stefan, 13.12.2026): „Der Admin hat überall einen Kreis
 * darum, animiert, dauerhaft.“ Die Shell kennt die Inhaber-Adresse der
 * Firma und meldet sie hier; jedes Avatar-Bild dieser Person trägt
 * dann den ruhig drehenden Ring — egal in welcher Liste es steht.
 */
import { useSyncExternalStore } from "react";

let adminEmail = "";
const subs = new Set<() => void>();

export function setAdminEmail(email: string | null | undefined) {
  const next = (email || "").trim().toLowerCase();
  if (next === adminEmail) return;
  adminEmail = next;
  subs.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}

/** Ist diese Adresse der Admin (Inhaber) der eigenen Firma? */
export function useIsAdminEmail(email: string | undefined): boolean {
  const current = useSyncExternalStore(subscribe, () => adminEmail, () => "");
  return !!email && !!current && email.trim().toLowerCase() === current;
}
