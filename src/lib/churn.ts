import { randomUUID } from "crypto";
import { listJson, putJson } from "./store";

/**
 * Warum jemand geht (Businessplan Schritt 15, 14.12.2026): beim Wechsel
 * zurück auf Free und beim Kündigen fragt Stundello EINMAL kurz nach dem
 * Grund. Freiwillig: ohne Grund geht es genauso. Gespeichert je Firma
 * unter tmax/churn/, nie mit Inhalt aus der Firma selbst, nur der Grund,
 * ein optionaler Satz, von welchem Tarif und auf welchem Weg.
 */

export const CHURN_REASONS = [
  { id: "preis", label: "Zu teuer" },
  { id: "funktion", label: "Mir fehlt etwas" },
  { id: "kompliziert", label: "Zu kompliziert fürs Team" },
  { id: "wenig", label: "Wir nutzen es zu wenig" },
  { id: "anderes-tool", label: "Wir nehmen ein anderes Programm" },
  { id: "pause", label: "Nur eine Pause" },
  { id: "sonst", label: "Etwas anderes" },
] as const;

export type ChurnReasonId = (typeof CHURN_REASONS)[number]["id"];

export type ChurnEntry = {
  id: string;
  at: string;
  companyId: string;
  companyName: string;
  byEmail: string;
  from: string;
  via: "free" | "cancel";
  reason?: ChurnReasonId;
  note?: string;
};

/** Grund aus dem Request prüfen. Unbekannte Werte fallen weg, Text max. 400 Zeichen. */
export function readChurn(body: Record<string, unknown>): { reason?: ChurnReasonId; note?: string } {
  const raw = String(body.reason || "");
  const reason = CHURN_REASONS.some((r) => r.id === raw) ? (raw as ChurnReasonId) : undefined;
  const note = typeof body.reasonNote === "string" ? body.reasonNote.trim().slice(0, 400) || undefined : undefined;
  return { reason, note };
}

export function churnLabel(id?: string): string {
  return CHURN_REASONS.find((r) => r.id === id)?.label || "ohne Grund";
}

export async function recordChurn(e: Omit<ChurnEntry, "id" | "at">): Promise<void> {
  const at = new Date().toISOString();
  const id = randomUUID();
  await putJson(`tmax/churn/${e.companyId}/${at.slice(0, 10)}-${id}.json`, { ...e, id, at }).catch(() => undefined);
}

export async function churnOf(companyId: string): Promise<ChurnEntry[]> {
  return (await listJson<ChurnEntry>(`tmax/churn/${companyId}/`).catch(() => [])).sort((a, b) => b.at.localeCompare(a.at));
}
