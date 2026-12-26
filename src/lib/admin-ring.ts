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

/**
 * Gesichter des Teams (26.12.2026): Listen ohne Bild-Adresse (Kalender, Aufgaben) zeigten Kürzel wie „KB", obwohl es ein Foto gibt.
 * Die Shell kennt das Team und legt die Bilder hier ab; jeder Avatar mit Adresse holt sich seins.
 */
let faces = new Map<string, string>();
export function setFaces(people: { email?: string; avatarUrl?: string }[] | null | undefined) {
  const next = new Map((people || []).filter((p) => p.email && p.avatarUrl).map((p) => [p.email!.toLowerCase(), p.avatarUrl!]));
  if (next.size === faces.size && [...next].every(([k, v]) => faces.get(k) === v)) return;
  faces = next;
  subs.forEach((fn) => fn());
}
export function useFace(email: string | undefined): string | undefined {
  return useSyncExternalStore(subscribe, () => (email ? faces.get(email.trim().toLowerCase()) : undefined), () => undefined);
}
