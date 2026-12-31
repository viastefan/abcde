/**
 * Konnektoren (Bündel 13): Stundello lässt sich von außen mit der eigenen
 * KI des Nutzers steuern (Claude, ChatGPT, Muse) — über zwei
 * Bausteine, die beide vollständig in der Hand des Nutzers liegen:
 *
 *  1. Persönliche Zugriffs-Tokens für den MCP-Endpunkt (/api/mcp):
 *     pro Firma erzeugt/widerrufen, im Speicher liegt nur der
 *     SHA-256-Hash des Geheimteils. Es gelten die Rollen-Rechte der
 *     Person, die das Token ausgestellt hat.
 *  2. Eigener Anthropic-Schlüssel (BYOK): Wer will, hinterlegt seinen
 *     eigenen API-Schlüssel, mit dem dann die App-KI arbeitet. Der
 *     Schlüssel liegt AES-256-GCM-verschlüsselt auf dem Server, wird
 *     nur maskiert angezeigt (letzte 4 Zeichen), nie geloggt und nie
 *     an den Browser zurückgegeben. Ohne eigenen Schlüssel gilt der
 *     Projekt-Schlüssel (ANTHROPIC_API_KEY), ohne beides läuft die
 *     App-KI regelbasiert wie bisher — ehrlich gekennzeichnet.
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "crypto";
import { platformKey } from "./ai/config";
import { deleteJson, getJson, listJson, putJson, updateJson } from "./store";
import type { StoredUser, UserRole } from "./types";

/* ── Persönliche Zugriffs-Tokens (MCP) ───────────────────────────────── */

export type ApiToken = {
  id: string;
  companyId: string;
  userEmail: string;
  userName: string;
  /** Rollen-Stand bei Ausstellung — die Rechte des Tokens. */
  role: UserRole;
  label: string;
  /** SHA-256 des Geheimteils — der Klartext existiert nur einmalig bei der Erzeugung. */
  hash: string;
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
  /** Zuletzt erkannter KI-Client (MCP clientInfo / User-Agent), z. B. „Claude Code“. */
  client?: string;
  /** Nur bei Anmeldung über Stundello (lib/mcp/oauth): Zugang läuft ab und erneuert sich. */
  expiresAt?: string;
  oauth?: { clientId: string; refreshHash: string; refreshExpiresAt: number; previousHash?: string; previousUntil?: number };
};

const tokenPath = (id: string) => `tmax/apitokens/${id}.json`;
const tokenPrefix = "tmax/apitokens/";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Token erzeugen — der Rückgabewert `token` wird nur dieses eine Mal gezeigt. */
export async function createApiToken(
  user: StoredUser,
  companyId: string,
  label: string,
  extra: Pick<ApiToken, "expiresAt" | "oauth"> = {},
): Promise<{ token: string; record: ApiToken }> {
  const id = randomBytes(8).toString("hex");
  const secret = randomBytes(32).toString("hex");
  const record: ApiToken = {
    id,
    companyId,
    userEmail: user.email.toLowerCase(),
    userName: user.name,
    role: user.role,
    label: (label || "").trim().slice(0, 60) || "KI-Verbindung",
    hash: sha256(secret),
    createdAt: new Date().toISOString(),
    ...extra,
  };
  await putJson(tokenPath(id), record);
  return { token: `stundello_${id}_${secret}`, record };
}

/** Zugang erneuern: neues Geheimnis am selben Datensatz, das alte gilt sofort nicht mehr. */
export async function rotateOauthToken(id: string, next: (t: ApiToken) => Pick<ApiToken, "expiresAt" | "oauth"> | null): Promise<string | null> {
  const secret = randomBytes(32).toString("hex");
  let ok = false;
  await updateJson<ApiToken>(tokenPath(id), (t) => {
    ok = false;
    if (!t || t.revokedAt) return undefined;
    const change = next(t);
    if (!change) return undefined;
    ok = true;
    return { ...t, ...change, hash: sha256(secret) };
  });
  return ok ? `stundello_${id}_${secret}` : null;
}

/** Token aus dem Authorization-Header auflösen (zeitkonstanter Vergleich). */
export async function resolveApiToken(full: unknown): Promise<ApiToken | null> {
  if (typeof full !== "string") return null;
  const parts = full.split("_");
  if (parts.length !== 3 || !["stundello", "schifta"].includes(parts[0]) || !/^[0-9a-f]{16}$/.test(parts[1])) return null;
  const record = await getJson<ApiToken>(tokenPath(parts[1]));
  if (!record || record.revokedAt || (record.expiresAt && Date.parse(record.expiresAt) < Date.now())) return null;
  const given = Buffer.from(sha256(parts[2]), "hex");
  const expected = Buffer.from(record.hash, "hex");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  // Nur den Zeitpunkt, auf frischem Stand: sonst könnte ein gerade erneuerter Zugang überschrieben werden.
  const usedAt = new Date().toISOString();
  void updateJson<ApiToken>(tokenPath(record.id), (t) => (t ? { ...t, lastUsedAt: usedAt } : undefined)).catch(() => undefined);
  return record;
}

/** Alle Tokens einer Firma (ohne Hash in der Ausgabe zu nutzen — nur Metadaten anzeigen). */
export async function listApiTokens(companyId: string): Promise<ApiToken[]> {
  const all = await listJson<ApiToken>(tokenPrefix);
  return all
    .filter((t) => t.companyId === companyId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Alle KI-Zugänge einer Person beenden (Austritt, Entfernen, Konto gelöscht); mit `companyId` nur die für diese Firma. */
export async function revokeTokensOf(email: string, companyId?: string): Promise<number> {
  const mail = email.trim().toLowerCase();
  const mine = (await listJson<ApiToken>(tokenPrefix)).filter((t) => t.userEmail === mail && !t.revokedAt && (!companyId || t.companyId === companyId));
  const at = new Date().toISOString();
  for (const t of mine) await updateJson<ApiToken>(tokenPath(t.id), (cur) => (cur && !cur.revokedAt ? { ...cur, revokedAt: at } : undefined));
  return mine.length;
}

/** `owner`: nur den eigenen Zugang (Mitarbeitende). Die Leitung beendet jeden Zugang ihrer Firma. */
export async function revokeApiToken(companyId: string, id: string, owner?: string): Promise<boolean> {
  if (!/^[0-9a-f]{16}$/.test(id)) return false;
  let done = false;
  await updateJson<ApiToken>(tokenPath(id), (t) => {
    done = Boolean(t && t.companyId === companyId && !t.revokedAt && (!owner || t.userEmail.toLowerCase() === owner.toLowerCase()));
    return done && t ? { ...t, revokedAt: new Date().toISOString() } : undefined;
  });
  return done;
}

/* ── Eigener Anthropic-Schlüssel (BYOK), AES-256-GCM-verschlüsselt ───── */

type ByokRecord = {
  v: 1;
  /** base64: IV (12) + Auth-Tag (16) + Chiffretext. */
  data: string;
  /** Letzte 4 Zeichen — nur zur Wiedererkennung in der Anzeige. */
  hint: string;
  updatedAt: string;
};

const byokPath = (email: string) => `tmax/byok/${encodeURIComponent(email.toLowerCase())}.json`;

// Gleicher Entwicklungs-Fallback wie in auth.ts — produktiv trägt
// AUTH_SECRET die Verschlüsselung; ohne ihn ist der Schutz ehrlich
// nur so stark wie der öffentliche Standard (Admin-Systemstatus warnt).
const BYOK_SECRET = process.env.AUTH_SECRET || "tmax-dev-secret-bitte-in-vercel-ersetzen";

function byokCipherKey(): Buffer {
  return scryptSync(BYOK_SECRET, "schifta-byok-v1", 32);
}

export async function setByokKey(email: string, key: string): Promise<{ hint: string }> {
  const clean = key.trim();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", byokCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const record: ByokRecord = {
    v: 1,
    data: Buffer.concat([iv, tag, encrypted]).toString("base64"),
    hint: clean.slice(-4),
    updatedAt: new Date().toISOString(),
  };
  await putJson(byokPath(email), record);
  return { hint: record.hint };
}

/** Schlüssel entschlüsseln — NUR serverseitig, nie an Clients geben. */
export async function getByokKey(email: string): Promise<string | null> {
  const record = await getJson<ByokRecord>(byokPath(email));
  if (!record) return null;
  try {
    const raw = Buffer.from(record.data, "base64");
    const decipher = createDecipheriv("aes-256-gcm", byokCipherKey(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null; // z. B. AUTH_SECRET gewechselt — Schlüssel gilt als nicht gesetzt
  }
}

export async function byokStatus(email: string): Promise<{ set: boolean; hint?: string }> {
  const record = await getJson<ByokRecord>(byokPath(email));
  return record ? { set: true, hint: record.hint } : { set: false };
}

export async function deleteByokKey(email: string): Promise<void> {
  await deleteJson(byokPath(email));
}

/** Hat die Person der Verarbeitung durch das Sprachmodell zugestimmt? */
export async function aiAllowed(email: string): Promise<boolean> {
  const { findUser } = await import("./auth");
  return Boolean((await findUser(email))?.aiConsentAt);
}

/** Warum es gerade kein Sprachmodell gibt: fehlt nur die Erlaubnis, sagen wir das. Sonst gilt der Text der Stelle. */
export async function noAiText(email: string, otherwise: string): Promise<string> {
  if (!(await aiAllowed(email)) && (await platformKey())) return "Erlaube Nello zuerst das Sprachmodell. Öffne Nello und tippe auf „Erlauben“.";
  return otherwise;
}

/**
 * Welcher Schlüssel gilt für diese Person? Eigener (BYOK) vor
 * Projekt-Schlüssel. null = kein Schlüssel → regelbasierter Modus.
 */
export async function resolveAiKey(
  email: string,
): Promise<{ key: string; source: "eigen" | "projekt" } | null> {
  const own = await getByokKey(email);
  if (own) return { key: own, source: "eigen" };
  // Projekt-Zugang (lib/ai/config.ts) nur mit Einwilligung der Person (16.12.2026):
  // Dann gehen Name, Frage und Plandaten an einen Anbieter außerhalb von Stundello.
  if (!(await aiAllowed(email))) return null;
  const env = await platformKey();
  if (env) return { key: env, source: "projekt" };
  return null;
}

/** Merkt sich, welcher KI-Client das Token zuletzt benutzt hat. */
export async function noteTokenClient(id: string, client: string): Promise<void> {
  const name = client.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name) return;
  await updateJson<ApiToken>(tokenPath(id), (t) => (t && t.client !== name ? { ...t, client: name } : undefined));
}
