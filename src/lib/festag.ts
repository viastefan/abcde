/**
 * Festag-Anbindung (Integrations-Stufe, 9. Dez. 2026):
 * Stundello ZEIGT offene Entscheidungen aus Festag im Tagesbild und verlinkt
 * dorthin — entschieden wird in Festag (dort ist das System of Record).
 *
 * Stand: Festag hat noch keine öffentliche Entscheidungs-Schnittstelle.
 * Darum liefert diese Stufe die Karten-Fläche + die Schnittstellen-Struktur
 * mit klar gekennzeichneten Demo-Daten. Sobald FESTAG_API_URL gesetzt ist
 * und der Endpunkt { decisions: [{ id, title, project, context?, dueLabel?, url }] }
 * liefert, werden echte Daten angezeigt (mode: "live").
 */
import type { FestagDecision } from "./types";

const FESTAG_BASE = "https://festag.app";

const DEMO_DECISIONS: FestagDecision[] = [
  {
    id: "demo-1",
    title: "Angebot für Januar freigeben?",
    project: "Fitnessstudio Landshut",
    context: "Der Kunde wartet auf die Freigabe des Januar-Angebots.",
    dueLabel: "fällig heute",
    url: FESTAG_BASE,
  },
  {
    id: "demo-2",
    title: "Neuen Reinigungsplan bestätigen?",
    project: "Bürokomplex Ost",
    context: "Zwei zusätzliche Rundgänge pro Woche ab nächster Woche.",
    dueLabel: "fällig morgen",
    url: FESTAG_BASE,
  },
];

export async function getFestagDecisions(): Promise<{ mode: "demo" | "live"; decisions: FestagDecision[] }> {
  const apiUrl = process.env.FESTAG_API_URL;
  if (apiUrl) {
    try {
      const res = await fetch(`${apiUrl.replace(/\/$/, "")}/decisions`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data?.decisions) ? data.decisions : [];
        const decisions: FestagDecision[] = list
          .filter((d: unknown): d is Record<string, unknown> => Boolean(d) && typeof d === "object")
          .map((d: Record<string, unknown>) => ({
            id: String(d.id || ""),
            title: String(d.title || "Offene Entscheidung"),
            project: String(d.project || ""),
            context: d.context ? String(d.context) : undefined,
            dueLabel: d.dueLabel ? String(d.dueLabel) : undefined,
            url: d.url ? String(d.url) : FESTAG_BASE,
          }))
          .filter((d: FestagDecision) => d.id);
        if (decisions.length) return { mode: "live", decisions };
      }
    } catch {
      // Fällt still auf Demo zurück — die Fläche bleibt nutzbar.
    }
  }
  return { mode: "demo", decisions: DEMO_DECISIONS };
}
