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
 *  Krankheit, Unfall und Schwangerschaft gehen nie hinaus: `callAnthropic` prüft jede Nachricht noch einmal (lib/ai/health.ts).
 *  3. Aufruf — `callAnthropic` ist der eine Weg zur API (Zeitlimit,
 *     Workspace-Kopf, ehrliche Fehler). Kein Modellaufruf außerhalb von
 *     src/lib/ai/ (Ausnahme: der ältere Bon-Scan nutzt hier die Modell-ID).
 */

import { carriesHealth, type HealthGuard } from "./health";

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

/* ── Vercel AI Gateway ───────────────────────────────────────────────────
 * Ohne eigenen Schlüssel geht Nello über das KI-Gateway von Vercel
 * (15.12.2026): Die laufende App weist sich mit dem Token aus, das Vercel
 * jeder Anfrage mitgibt. Abgerechnet wird über das Gateway-Guthaben des
 * Vercel-Teams. Lehnt das Gateway ab (kein Guthaben, nicht erlaubt), gilt
 * Nello zehn Minuten als nicht verbunden und die festen Regeln antworten.
 */
const GATEWAY = "gateway:";
let gatewayOffUntil = 0;
let gatewayReason = "";

async function gatewayKey(): Promise<string | null> {
  if (Date.now() < gatewayOffUntil) return null;
  const own = clean(process.env.AI_GATEWAY_API_KEY ?? "");
  if (own) return GATEWAY + own;
  if (!process.env.VERCEL) return null;
  try {
    const { headers } = await import("next/headers");
    const token = (await headers()).get("x-vercel-oidc-token");
    return token ? GATEWAY + token : null;
  } catch {
    return null; // außerhalb einer Anfrage gibt es kein Token
  }
}

/** Schlüssel für die Plattform: eigener Anthropic-Schlüssel, sonst das Gateway. */
export async function platformKey(): Promise<string | null> {
  return projectKey() || (await gatewayKey());
}

/** Kurze Prüfung der Verbindung mit einer winzigen Anfrage (nie mit Schlüssel-Details). */
export async function probePlatform(): Promise<{ connected: boolean; via: string | null; reason?: string }> {
  const key = await platformKey();
  if (!key) return { connected: false, via: null, reason: gatewayReason || "kein Zugang" };
  const via = key.startsWith(GATEWAY) ? "vercel" : "anthropic";
  const res = await callAnthropic({ key, tier: TASK_TIER.ask, timeoutMs: 15_000, body: { max_tokens: 16, messages: [{ role: "user", content: "Sag ok." }] } });
  return res.ok ? { connected: true, via } : { connected: false, via, reason: via === "vercel" ? gatewayReason || res.error : res.error };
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

/** Aktuelle Modell-IDs (platform.claude.com, Stand 28.12.2026). Per Env überschreibbar. */
const DEFAULT_MODELS: Record<ModelTier, string> = {
  standard: "claude-sonnet-5-6",
  leicht: "claude-haiku-5-5",
  tief: "claude-opus-5-6",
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

/** claude-sonnet-5-5 → anthropic/claude-sonnet-5.5 (Schreibweise des Gateways). */
function gatewayModel(id: string): string {
  return id.includes("/") ? id : `anthropic/${id.replace(/-(\d+)-(\d+)$/, "-$1.$2")}`;
}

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
  /** Objektnamen der Firma und, bei allgemeinen Texten, die Namen im Team (lib/ai/health.ts). Ohne Angabe gilt die strengste Prüfung. */
  guard?: HealthGuard;
}): Promise<AnthropicResult> {
  // Letzte Sperre vor dem Netz. Die Wege davor antworten schon freundlicher; hier geht einfach nichts hinaus.
  if (carriesHealth(opts.body.messages, opts.guard)) return { ok: false, status: 451, error: "Darin steht etwas zu Krankheit oder Unfall. Das geht an kein Sprachmodell." };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 45_000);
  try {
    const viaGateway = opts.key.startsWith(GATEWAY);
    const payload = { model: modelFor(opts.tier), ...opts.body };
    const call = (model: string) => fetch(viaGateway ? "https://ai-gateway.vercel.sh/v1/messages" : "https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "anthropic-version": "2023-06-01",
        ...(viaGateway ? { Authorization: `Bearer ${opts.key.slice(GATEWAY.length)}` } : { "x-api-key": opts.key, ...workspaceHeaders() }),
      },
      body: JSON.stringify({ ...payload, model: viaGateway ? gatewayModel(model) : model }),
      signal: ctrl.signal,
    });
    let res = await call(String(payload.model));
    // Ohne Guthaben gibt das Gateway nur kleine Modelle frei: dann antwortet das schnelle Modell desselben Anbieters.
    if (viaGateway && res.status === 403 && opts.tier !== "leicht") res = await call(modelFor("leicht"));
    if (!res.ok && viaGateway) {
      const why = (await res.text().catch(() => "")).slice(0, 300);
      console.error("[ai] gateway", res.status, why);
      if (res.status === 401 || res.status === 402 || res.status === 403) {
        gatewayOffUntil = Date.now() + 10 * 60_000;
        gatewayReason = res.status === 401 ? "nicht freigegeben" : "kein Guthaben";
      }
      // Kein 401 nach außen: Die Person hat keinen Schlüssel, den sie prüfen könnte.
      return { ok: false, status: 503, error: "Die KI ist gerade nicht erreichbar." };
    }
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
