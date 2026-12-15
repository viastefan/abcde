/**
 * KI-Zugang an EINER Stelle (Master-Prompt KI-Implementierung, 13.12.2026):
 *
 *  1. Schlüssel — gefunden, wie auch immer er in Vercel eingetragen wurde
 *     (Muster aus Festag): die üblichen Namen (ANTHROPIC_API_KEY,
 *     CLAUDE_API_KEY …), sonst jede Variable, deren Wert wie ein
 *     Anthropic-Schlüssel aussieht (`sk-ant-…`). Beim Einfügen
 *     mitgekommene Leerzeichen, Zeilenumbrüche, Anführungszeichen und ein
 *     „Bearer " werden entfernt. Der Wert wird nie geloggt und nie an den
 *     Browser gegeben — nur der NAME der Variable taucht im Status auf.
 *  2. Modelle — drei Stufen, serverseitig konfiguriert statt verstreut:
 *     standard (Alltag, Fragen, Befehle), leicht (kurze Deutungen),
 *     tief (Planung, Berichte). Per Env überschreibbar.
 *  3. Aufruf — `callAnthropic` ist der eine Weg zur API (Zeitlimit,
 *     Workspace-Kopf, ehrliche Fehler). Kein Modellaufruf außerhalb von
 *     src/lib/ai/ (Ausnahme: der ältere Bon-Scan nutzt hier die Modell-ID).
 */

const KEY_NAMES = [
  "ANTHROPIC_API_KEY",
  "CLAUDE_API_KEY",
  "ANTHROPIC_KEY",
  "CLAUDE_KEY",
  "ANTHROPIC_API_TOKEN",
  "ANTHROPIC_TOKEN",
  "SCHIFTA_AI_KEY",
];

const WS_NAMES = ["ANTHROPIC_WORKSPACE_ID", "ANTHROPIC_WORKSPACE", "CLAUDE_WORKSPACE_ID", "CLAUDE_WORKSPACE"];

const clean = (v: string) =>
  v
    .replace(/^\s*(?:Bearer\s+)?["'`]?/i, "")
    .replace(/["'`]?\s*$/, "")
    .replace(/\s+/g, "");

export type ProjectKeyInfo = { key: string | null; source: string | null; looksValid: boolean };

let cached: ProjectKeyInfo | null = null;

/** Projekt-Schlüssel aus der Umgebung (nie geloggt). */
export function projectKeyInfo(): ProjectKeyInfo {
  if (cached?.key) return cached;
  let key: string | null = null;
  let source: string | null = null;
  for (const n of KEY_NAMES) {
    const v = process.env[n];
    if (v && clean(v)) {
      key = clean(v);
      source = n;
      break;
    }
  }
  if (!key) {
    for (const [n, v] of Object.entries(process.env)) {
      if (v && /^\s*["'`]?(?:Bearer\s+)?sk-ant-/i.test(v)) {
        key = clean(v);
        source = n;
        break;
      }
    }
  }
  cached = { key, source, looksValid: Boolean(key && key.startsWith("sk-ant-")) };
  return cached;
}

export function projectKey(): string | null {
  return projectKeyInfo().key;
}

/** Workspace-ID für Schlüssel, die keinem Workspace zugeordnet sind. */
function workspaceHeaders(): Record<string, string> {
  for (const n of WS_NAMES) {
    const v = clean(process.env[n] ?? "");
    if (v) return { "anthropic-workspace-id": v };
  }
  for (const v of Object.values(process.env)) {
    if (v && /^\s*["'`]?wrkspc_/i.test(v)) return { "anthropic-workspace-id": clean(v) };
  }
  return {};
}

/* ── Modelle ─────────────────────────────────────────────────────────── */

export type ModelTier = "standard" | "leicht" | "tief";

/** Aktuelle Modell-IDs (Stand 13.12.2026). Per Env überschreibbar. */
const DEFAULT_MODELS: Record<ModelTier, string> = {
  standard: "claude-sonnet-5-5",
  leicht: "claude-haiku-5-5",
  tief: "claude-opus-5-5",
};

export function modelFor(tier: ModelTier): string {
  const env =
    tier === "standard"
      ? process.env.SCHIFTA_AI_MODEL || process.env.ANTHROPIC_MODEL
      : tier === "leicht"
        ? process.env.SCHIFTA_AI_MODEL_LIGHT
        : process.env.SCHIFTA_AI_MODEL_DEEP;
  return (env && env.trim()) || DEFAULT_MODELS[tier];
}

/** Welche Aufgabe welche Stufe nutzt — die eine Zuordnung. */
export const TASK_TIER = {
  ask: "standard",
  planDraft: "tief",
  changeRequest: "leicht",
  receipt: "standard",
  importRead: "standard",
} as const satisfies Record<string, ModelTier>;

/* ── Aufruf ──────────────────────────────────────────────────────────── */

export type AnthropicResult =
  | { ok: true; data: { content: { type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> }[]; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number } } }
  | { ok: false; status: number; error: string };

/**
 * Der eine Weg zur Anthropic-API. Wirft nie: Fehler kommen als
 * verständlicher Satz zurück (ohne Schlüssel-Details).
 */
export async function callAnthropic(opts: {
  key: string;
  tier: ModelTier;
  body: Record<string, unknown>;
  timeoutMs?: number;
  /** Messen: wem und wofür der Aufruf gezählt wird (Tokens, Kosten). */
  meter?: { companyId: string; kind: import("./usage").UsageKind };
}): Promise<AnthropicResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 45_000);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": opts.key,
        "anthropic-version": "2023-06-01",
        ...workspaceHeaders(),
      },
      body: JSON.stringify({ model: modelFor(opts.tier), ...opts.body }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error:
          res.status === 401
            ? "Der KI-Schlüssel wurde abgelehnt — bitte prüfen."
            : res.status === 429
              ? "Die KI ist gerade ausgelastet — gleich noch einmal versuchen."
              : "Die KI ist gerade nicht erreichbar.",
      };
    }
    const data = await res.json();
    if (opts.meter) {
      const { recordUsage } = await import("./usage");
      await recordUsage(opts.meter.companyId, opts.meter.kind, opts.tier, data?.usage);
    }
    return { ok: true, data };
  } catch {
    return { ok: false, status: 0, error: "Die KI hat nicht rechtzeitig geantwortet." };
  } finally {
    clearTimeout(timer);
  }
}

/** Text aus einer Antwort ziehen. */
export function textOf(data: { content: { type: string; text?: string }[] }): string {
  return data.content
    .filter((c) => c.type === "text")
    .map((c) => c.text || "")
    .join("\n")
    .trim();
}
