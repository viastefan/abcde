/**
 * Telefonnummer mit Vorwahl (Stefan, 16.12.2026): Deutschland, Österreich,
 * Schweiz. Gespeichert wird immer „+49 163 …". Eine andere Vorwahl bleibt, wie
 * sie eingefügt wurde. Dieselben Regeln wie ios/Stundello/Design/PhoneField.swift.
 */
import type { Country } from "./region";

export const PHONE_CODES: { id: Country; code: string }[] = [
  { id: "DE", code: "+49" },
  { id: "AT", code: "+43" },
  { id: "CH", code: "+41" },
];
const bare = (s: string) => s.replace("(0)", "").replace(/[^\d /-]/g, "").replace(/^[^1-9]+/, "");

export function splitPhone(raw: string, fallback: Country): { country: Country | null; rest: string } {
  const s = raw.trim().replace(/^00/, "+");
  if (!s.startsWith("+")) return { country: fallback, rest: bare(s) };
  const hit = PHONE_CODES.find((c) => s.startsWith(c.code));
  return hit ? { country: hit.id, rest: bare(s.slice(3)) } : { country: null, rest: s };
}
export function joinPhone(country: Country, rest: string): string {
  const n = bare(rest);
  return n ? `${PHONE_CODES.find((c) => c.id === country)!.code} ${n}` : "";
}
