import type { AppNotification } from "./types";

/**
 * Wie wichtig ist eine Nachricht? (Stefan, 26.12.2026, 17:13: „Wichtige als wichtig markieren oder dringliche als dringlich")
 * Dringend: heute oder morgen fehlt sonst jemand, jemand ist verletzt, eine Frist läuft in höchstens sieben Tagen ab.
 * Wichtig: wartet auf eine Entscheidung oder betrifft Vertrag, Lohn oder einen Schaden. Alles andere bleibt ohne Marke,
 * sonst sagt sie nichts mehr. `important` setzt die Person selbst und gilt vor der Regel; Gelesenes verliert die Marke der Regel.
 */
export type Level = "dringend" | "wichtig";
const ASKS = new Set(["absence.request", "swap.request", "shift.request", "correction.request", "location.request", "agreement", "wage.change", "staff.data", "insurance.due", "ki.wartet", "note.damage", "device.due", "service.due", "chat.report"]);

export function levelOf(n: AppNotification, now = new Date()): Level | undefined {
  if (n.important === true) return "wichtig";
  if (n.important === false || n.readAt) return undefined;
  const day = (add: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(now.getTime() + add * 86_400_000));
  const words = `${n.title} ${n.body}`;
  const soon = Boolean(n.plan && n.plan.date >= day(0) && n.plan.date <= day(1));
  if (n.kind === "incident.new") return "dringend";
  if (n.kind === "shift.start" && /noch nicht begonnen/i.test(words)) return "dringend";
  if (n.kind === "cover.assigned" || (soon && n.plan!.change !== "neu")) return "dringend";
  if (/Zahlung hat nicht geklappt/i.test(words)) return "dringend";
  // Dringend gemeldetes Material wird heute noch gebraucht (lib/submit/material.ts setzt „Dringend:" vor den Titel).
  if (n.kind === "material.request" && /^Dringend:/.test(n.title)) return "dringend";
  if (n.kind === "contract.deadline") {
    const m = /(\d{2})\.(\d{2})\.(\d{4})/.exec(n.body);
    return m && `${m[3]}-${m[2]}-${m[1]}` <= day(7) ? "dringend" : "wichtig";
  }
  if (n.kind === "time.decision" && /zurück/i.test(words)) return "wichtig";
  return ASKS.has(n.kind) ? "wichtig" : undefined;
}
