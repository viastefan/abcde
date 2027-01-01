/**
 * KI-Meldungen (13.12.2026): Was eine verbundene KI (Claude, Codex,
 * Muse, ChatGPT, Cursor …) über den MCP-Konnektor in Stundello tut, steht
 * als Meldung im Dashboard. Zwei Arten:
 *   - „aktion“: jede verändernde Werkzeug-Aktion, automatisch erfasst.
 *   - „bericht“: die KI hält selbst fest, was umgesetzt wurde, und kann
 *     denselben Bericht live fortschreiben (läuft → abgeschlossen).
 * Inhalte sind gekürzt, Geheimnisse werden nie gespeichert.
 */
import { MORE_READ } from "./mcp/titel";
import { randomUUID } from "crypto";
import { getJson, listJson, putJson } from "./store";

export type AiClientKey = "claude" | "codex" | "muse" | "chatgpt" | "cursor" | "gemini" | "ki";
export type AiActivityStatus = "laeuft" | "abgeschlossen" | "hinweis" | "fehler";

/** Woran die Meldung hängt: der Einsatz oder die Aufgabe, zum Öffnen und als Nachweis (Stefan, 31.12.2026: „als Beweis, dass das auch funktioniert hat"). */
export type AiRef = { type: "shift" | "task"; id: string; email: string; name?: string; date?: string; startTime?: string; endTime?: string; place?: string; told?: boolean };

export type AiActivity = {
  id: string;
  companyId: string;
  kind: "aktion" | "bericht";
  clientKey: AiClientKey;
  client: string;
  tokenId?: string;
  actorEmail: string;
  actorName: string;
  tool?: string;
  title: string;
  text?: string;
  items?: { text: string; done: boolean }[];
  ref?: AiRef;
  /** Prüfnummer aus der Protokoll-Kette. */
  proof?: { no: number; sum: string };
  status: AiActivityStatus;
  createdAt: string;
  updatedAt: string;
};

const CLIENT_NAMES: Record<AiClientKey, string> = {
  claude: "Claude",
  codex: "Codex",
  muse: "Muse",
  chatgpt: "ChatGPT",
  cursor: "Cursor",
  gemini: "Gemini",
  ki: "KI",
};

/** Erkennt den KI-Client aus Name (MCP clientInfo), User-Agent oder Token-Bezeichnung. */
export function clientOf(...hints: (string | undefined | null)[]): { key: AiClientKey; name: string } {
  const s = hints.filter(Boolean).join(" ").toLowerCase();
  // Codex vor ChatGPT/OpenAI prüfen, Muse vor allem anderen.
  const key: AiClientKey = /\bmuse\b/.test(s)
    ? "muse"
    : /codex/.test(s)
      ? "codex"
      : /claude|anthropic/.test(s)
        ? "claude"
        : /chatgpt|openai/.test(s)
          ? "chatgpt"
          : /cursor/.test(s)
            ? "cursor"
            : /gemini|google/.test(s)
              ? "gemini"
              : "ki";
  return { key, name: CLIENT_NAMES[key] };
}

/** Liest aus der Antwort eines Werkzeugs, was angelegt oder geändert wurde. */
export function refOf(data: unknown): AiRef | undefined {
  const d = (data || {}) as { entry?: Record<string, unknown>; task?: Record<string, unknown>; benachrichtigt?: boolean };
  const s = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  const x = d.entry || d.task;
  const id = s(x?.id), email = s(d.entry ? x?.userEmail : x?.forEmail)?.toLowerCase();
  if (!x || !id || !email) return undefined;
  return { type: d.entry ? "shift" : "task", id, email, date: s(x.date), startTime: s(x.startTime), endTime: s(x.endTime), place: s(x.label) || s(x.title), ...(typeof d.benachrichtigt === "boolean" ? { told: d.benachrichtigt } : {}) };
}

const dir = (companyId: string) => `tmax/aiactivity/${companyId}/`;
const path = (companyId: string, id: string) => `${dir(companyId)}${id}.json`;

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export async function recordActivity(input: {
  companyId: string;
  kind: AiActivity["kind"];
  clientKey: AiClientKey;
  client: string;
  tokenId?: string;
  actorEmail: string;
  actorName: string;
  tool?: string;
  title: string;
  text?: string;
  items?: { text: string; done: boolean }[];
  ref?: AiRef;
  proof?: { no: number; sum: string };
  status: AiActivityStatus;
}): Promise<AiActivity> {
  const now = new Date().toISOString();
  const entry: AiActivity = {
    ...input,
    id: randomUUID(),
    title: clip(input.title, 200) || "Meldung",
    text: clip(input.text, 4000) || undefined,
    items: input.items?.slice(0, 30).map((i) => ({ text: clip(i.text, 200), done: Boolean(i.done) })).filter((i) => i.text),
    createdAt: now,
    updatedAt: now,
  };
  await putJson(path(input.companyId, entry.id), entry);
  return entry;
}

/** Bericht fortschreiben — nur derselbe Firmen-Kontext, nur Berichte. */
export async function updateReport(
  companyId: string,
  id: string,
  patch: { title?: string; text?: string; items?: { text: string; done: boolean }[]; status?: AiActivityStatus },
): Promise<AiActivity | null> {
  const safe = id.replace(/[^a-zA-Z0-9-]/g, "");
  if (!safe) return null;
  const entry = await getJson<AiActivity>(path(companyId, safe));
  if (!entry || entry.kind !== "bericht" || entry.companyId !== companyId) return null;
  if (patch.title) entry.title = clip(patch.title, 200) || entry.title;
  if (patch.text !== undefined) entry.text = clip(patch.text, 4000) || undefined;
  if (patch.items) entry.items = patch.items.slice(0, 30).map((i) => ({ text: clip(i.text, 200), done: Boolean(i.done) })).filter((i) => i.text);
  if (patch.status) entry.status = patch.status;
  entry.updatedAt = new Date().toISOString();
  await putJson(path(companyId, safe), entry);
  return entry;
}

export async function listActivity(companyId: string, limit = 60): Promise<AiActivity[]> {
  const all = await listJson<AiActivity>(dir(companyId));
  return all
    .filter((a) => a && a.companyId === companyId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, limit);
}

/** Nur lesen: läuft ohne Rückfrage, bei Nello (api/ai/ask) wie bei verbundenen KIs (api/mcp). Neue Lese-Werkzeuge hier eintragen, sonst fragt Nello „Soll ich das tun?". */
export const READ_ONLY_TOOLS = new Set(["schifta_team_list", "schifta_schedule_list", "schifta_tasks_list", "schifta_times_list", "schifta_updates", "schifta_sites_list", "schifta_live", "schifta_absences_list", "schifta_forms_list", "schifta_rooms_list", "schifta_replacement_find", "schifta_missing_list", "schifta_corrections_list", ...MORE_READ]);
