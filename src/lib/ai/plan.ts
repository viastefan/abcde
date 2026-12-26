/**
 * KI-Steuerung je Tarif (Stefan, 13.12.2026): Die App-KI ist in jedem
 * Tarif da — was sie darf, wächst mit dem Tarif. Eine Stelle für Server
 * (welche Werkzeuge, wie viele Anfragen am Tag) und Oberfläche (was die
 * KI in Worten kann, was ein Upgrade freischaltet).
 *
 *  Free  — fragen und nachsehen: Team, Plan, Aufgaben, Zeiten.
 *  Team  — dazu anlegen: Einsätze, Aufgaben, Nachrichten, Berichte,
 *          und Plan-Vorschläge aus den Verfügbarkeiten.
 *  Ultra — dazu planen lassen: Der Plan für einen Zeitraum entsteht
 *          und wird direkt eingeteilt.
 *
 * Alles Verändernde braucht immer die ausdrückliche Bestätigung der
 * Person (siehe /api/ai/ask) — auch in Ultra.
 */
import { tarifFuer, tarifIdOf, type TarifId } from "../tarif";

export const READ_TOOLS = [
  "schifta_team_list",
  "schifta_schedule_list",
  "schifta_tasks_list",
  "schifta_times_list",
  "schifta_updates",
  "schifta_sites_list",
  "schifta_rooms_list",
  "schifta_live",
  "schifta_absences_list",
  "schifta_forms_list",
] as const;
/** Geht in jedem Tarif: von Hand ist es das auch. */
// Einladen gehört zum Grundumfang: ohne Team geht nichts (17.12.2026, vorher stand es in keiner Stufe und lief nie).
const BASE_TOOLS = ["schifta_site_create", "schifta_team_invite", "schifta_absence_request", "schifta_busy_set", "schifta_busy_clear", "schifta_correction_create", "schifta_complaint_create", "schifta_material_order", "schifta_form_submit"] as const;
const TEAM_TOOLS = [
  "schifta_schedule_create",
  "schifta_task_create",
  "schifta_chat_send",
  "schifta_announcement_create",
  "schifta_rooms_set",
  "schifta_report_create",
  "schifta_plan_propose",
  "schifta_schedule_move",
  "schifta_replacement_find",
  "schifta_import",
  "schifta_note_create",
] as const;
const ULTRA_TOOLS = ["schifta_plan_auto"] as const;

export type AiPlan = {
  tarif: TarifId;
  tools: string[];
  /** Anfragen pro Firma und Tag (Kosten-Schutz). */
  dailyLimit: number;
  /** Was die KI in diesem Tarif kann — kurz, in Worten. */
  abilities: string[];
  /** Was das nächste Upgrade freischaltet (leer in Ultra). */
  next?: { tarif: TarifId; abilities: string[] };
};

const ABILITIES: Record<TarifId, string[]> = {
  free: ["Fragen zu Team, Plan, Aufgaben und Zeiten beantworten"],
  team: [
    "Einsätze und Aufgaben anlegen",
    "Nachrichten und Ansagen ans Team schicken",
    "Berichte erstellen",
    "Notizen und Schäden an Objekten festhalten",
    "Plan-Vorschläge aus den Verfügbarkeiten machen",
    "Live mit Nello sprechen",
  ],
  ultra: ["Den Plan für einen Zeitraum automatisch einteilen"],
};

export function aiPlanOf(company: { tarif?: string } | null | undefined): AiPlan {
  const tarif = tarifIdOf(company);
  if (tarif === "ultra") {
    return {
      tarif,
      tools: [...READ_TOOLS, ...BASE_TOOLS, ...TEAM_TOOLS, ...ULTRA_TOOLS],
      dailyLimit: 1000,
      abilities: [...ABILITIES.free, ...ABILITIES.team, ...ABILITIES.ultra],
    };
  }
  if (tarif === "team") {
    return {
      tarif,
      tools: [...READ_TOOLS, ...BASE_TOOLS, ...TEAM_TOOLS],
      dailyLimit: 300,
      abilities: [...ABILITIES.free, ...ABILITIES.team],
      next: { tarif: "ultra", abilities: ABILITIES.ultra },
    };
  }
  return {
    tarif,
    tools: [...READ_TOOLS, ...BASE_TOOLS],
    dailyLimit: 30,
    abilities: ABILITIES.free,
    next: { tarif: "team", abilities: ABILITIES.team },
  };
}

/** Plan für eine Person: Firma oder eigenes Plus, das bessere gilt. Eigenes Plus zählt auf ein eigenes Kontingent. */
export function aiPlanFor(user: { email: string; eigenerTarif?: string }, company: { id: string; tarif?: string } | null | undefined): { plan: AiPlan; meter: string } {
  const tarif = tarifFuer(user, company);
  const own = tarif !== tarifIdOf(company);
  return { plan: aiPlanOf({ tarif }), meter: own || !company ? `p-${Buffer.from(user.email.toLowerCase()).toString("hex")}` : company.id };
}

/** Kleinster Tarif, in dem ein Werkzeug freigeschaltet ist. */
export function tarifForTool(tool: string): TarifId {
  if ((ULTRA_TOOLS as readonly string[]).includes(tool)) return "ultra";
  if ((TEAM_TOOLS as readonly string[]).includes(tool)) return "team";
  return "free";
}
