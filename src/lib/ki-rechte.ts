/**
 * Was eine verbundene KI (Claude, ChatGPT, Gemini …) über den Konnektor darf (Stefan, 02.01.2027, Punkt 37: „dort auch
 * Konnektor-Verbindungen, damit Nello deren Anweisungen ausführen darf, groß"). Jede Person stellt es für sich je KI ein, in der App unter
 * „Nello und Sprachmodell". Ohne Eintrag ist alles erlaubt wie bisher; ausgeschaltet wird je Bereich.
 * Diese Datei ist reine Rechnung ohne Speicher, damit sie sich prüfen lässt (`scripts/ki-rechte-check.ts`). Gelesen und geschrieben wird
 * in `ki-rechte-store.ts`, durchgesetzt in `api/mcp` vor jedem Werkzeug: der Server lehnt ab, die App blendet nicht nur aus.
 * Nie über den Konnektor, egal was hier steht: Schicht starten und beenden, Krankmeldung, Unfall, Lohndaten (dafür gibt es keine Werkzeuge).
 */
export const KI_GROUPS = ["lesen", "planen", "aufgaben", "nachrichten", "eintragen", "verwalten"] as const;
export type KiGroup = (typeof KI_GROUPS)[number];
export type KiRights = Record<KiGroup, boolean>;
/** Je KI nur, was ausgeschaltet ist: fehlt ein Bereich, ist er an. */
export type KiRightsFile = { off?: Record<string, KiGroup[]>; updatedAt?: string };

export const KI_CLIENTS = ["claude", "chatgpt", "gemini", "muse", "cursor", "ki"] as const;

const PLAN = ["schifta_schedule_create", "schifta_schedule_move", "schifta_schedule_update", "schifta_schedule_cancel", "schifta_schedule_request", "schifta_schedule_request_decide", "schifta_plan_propose", "schifta_plan_auto", "schifta_busy_set", "schifta_busy_clear"];
const TASKS = ["schifta_task_create", "schifta_task_update", "schifta_task_delete", "schifta_task_done", "schifta_note_create", "schifta_note_resolve"];
const MESSAGES = ["schifta_chat_send", "schifta_announcement_create"];
const ENTRIES = ["schifta_absence_request", "schifta_absence_cancel", "schifta_correction_create", "schifta_complaint_create", "schifta_complaint_update", "schifta_material_order", "schifta_material_status", "schifta_form_submit", "schifta_device_defect"];

/** Codex läuft unter ChatGPT, wie in der App. */
export const rightsKey = (client: string): string => { const k = (client || "ki").toLowerCase(); return k === "codex" ? "chatgpt" : (KI_CLIENTS as readonly string[]).includes(k) ? k : "ki"; };

/** Zu welchem Bereich ein Werkzeug gehört. Der eigene Arbeitsbericht der KI gehört zu keinem und geht immer. */
export function groupOf(tool: string, readOnly: boolean): KiGroup | null {
  if (tool === "schifta_report") return null;
  if (readOnly) return "lesen";
  if (PLAN.includes(tool)) return "planen";
  if (TASKS.includes(tool)) return "aufgaben";
  if (MESSAGES.includes(tool)) return "nachrichten";
  if (ENTRIES.includes(tool)) return "eintragen";
  // Alles Übrige verändert Team, Objekte, Verträge oder Rechnungen. Neue Werkzeuge landen damit im strengsten Bereich, nie im freien.
  return "verwalten";
}

export function rightsOf(file: KiRightsFile | null, client: string): KiRights {
  const off = new Set(file?.off?.[rightsKey(client)] || []);
  return Object.fromEntries(KI_GROUPS.map((g) => [g, !off.has(g)])) as KiRights;
}

/** Der Bereich, der dieses Werkzeug für diese KI sperrt, sonst null. */
export function stoppedBy(file: KiRightsFile | null, client: string, tool: string, readOnly: boolean): KiGroup | null {
  const g = groupOf(tool, readOnly);
  return g && !rightsOf(file, client)[g] ? g : null;
}

export function withRight(file: KiRightsFile | null, client: string, group: KiGroup, on: boolean, now = new Date()): KiRightsFile {
  const key = rightsKey(client), off = { ...(file?.off || {}) };
  const set = new Set(off[key] || []);
  if (on) set.delete(group); else set.add(group);
  if (set.size) off[key] = KI_GROUPS.filter((g) => set.has(g)); else delete off[key];
  return { off, updatedAt: now.toISOString() };
}

export const KI_GROUP_TITLES: Record<KiGroup, string> = {
  lesen: "Lesen", planen: "Einsätze planen", aufgaben: "Aufgaben und Notizen", nachrichten: "Nachrichten und Ansagen", eintragen: "Anträge und Meldungen", verwalten: "Team, Objekte und Verträge",
};
