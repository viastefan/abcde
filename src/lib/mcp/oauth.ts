/**
 * Anmeldung für fremde KIs (Stefan, 16.12.2026): Claude, ChatGPT und Gemini
 * tragen im Browser nur die MCP-Adresse ein und melden die Person dann bei
 * Stundello an (OAuth 2.1 mit PKCE, RFC 8414/9728, Selbst-Registrierung RFC 7591).
 *
 * Regeln: nur Code mit PKCE S256, Rücksprung muss exakt zur Registrierung passen,
 * Codes gelten 2 Minuten und genau einmal, im Speicher liegen nur SHA-256-Hashes.
 * Der Zugang ist ein normales Zugriffs-Token (lib/connectors): gleiche Rechte,
 * gleiche Liste, gleicher Widerruf. Erneuern tauscht beide Geheimnisse aus.
 */
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { createApiToken, rotateOauthToken, type ApiToken } from "../connectors";
import { findUser } from "../auth";
import { companyById } from "../company";
import { deleteJson, getJson, putJson, updateJson } from "../store";

export const CODE_TTL_MS = 2 * 60_000;
export const ACCESS_TTL_S = 8 * 3600;
export const REFRESH_TTL_MS = 90 * 24 * 3600_000;

export type OauthClient = { id: string; name: string; redirectUris: string[]; secretHash?: string; createdAt: string };
type Code = { clientId: string; redirectUri: string; challenge: string; email: string; companyId: string; expiresAt: number; used?: boolean };

const sha = (v: string) => createHash("sha256").update(v).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const isHex = (v: unknown, n: number): v is string => typeof v === "string" && new RegExp(`^[0-9a-f]{${n}}$`).test(v);
const clientPath = (id: string) => `tmax/oauthclients/${id}.json`;
const codePath = (code: string) => `tmax/oauthcodes/${sha(code)}.json`;

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version",
  "Cache-Control": "no-store",
};
export const preflight = () => new Response(null, { status: 204, headers: CORS });
export const oauthError = (error: string, description: string, status = 400) =>
  Response.json({ error, error_description: description }, { status, headers: CORS });

/** Wohin nach der Anmeldung gesprungen werden darf. */
export function cleanRedirect(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 600) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.hash || u.username || u.password) return null;
  if (u.protocol === "https:") return raw;
  if (u.protocol === "http:") return isLoopback(u) ? raw : null;
  // Programme auf dem Rechner melden sich über ein eigenes Schema zurück (cursor://, vscode://).
  if (/^(javascript|data|blob|file|vbscript|about|view-source|ws|wss|ftp|intent):$/.test(u.protocol)) return null;
  return /^[a-z][a-z0-9+.-]{2,40}:\/\//.test(raw) ? raw : null;
}
const isLoopback = (u: URL) => u.hostname === "127.0.0.1" || u.hostname === "[::1]" || u.hostname === "localhost";

/** Exakter Vergleich; nur am eigenen Rechner darf der Port wechseln (RFC 8252). */
export function redirectAllowed(client: OauthClient, raw: string): boolean {
  if (client.redirectUris.includes(raw)) return true;
  if (!cleanRedirect(raw)) return false;
  const u = new URL(raw);
  if (u.protocol !== "http:" || !isLoopback(u)) return false;
  return client.redirectUris.some((r) => {
    const k = new URL(r);
    return k.protocol === "http:" && k.hostname === u.hostname && k.pathname === u.pathname && k.search === u.search;
  });
}

export async function registerClient(input: { name: string; redirectUris: string[]; withSecret: boolean }): Promise<{ client: OauthClient; secret?: string }> {
  const secret = input.withSecret ? randomBytes(32).toString("hex") : undefined;
  const client: OauthClient = {
    id: randomBytes(16).toString("hex"),
    name: input.name,
    redirectUris: input.redirectUris,
    ...(secret ? { secretHash: sha(secret) } : {}),
    createdAt: new Date().toISOString(),
  };
  await putJson(clientPath(client.id), client);
  return { client, secret };
}

export const findClient = async (id: unknown) => (isHex(id, 32) ? getJson<OauthClient>(clientPath(id)) : null);

/** Wer fragt wirklich? Der Name in der Registrierung ist frei wählbar, die Rücksprung-Adresse nicht. */
export function knownHost(redirectUri: string): string | null {
  const u = new URL(redirectUri);
  if (u.protocol !== "https:") return null;
  const under = (d: string) => u.hostname === d || u.hostname.endsWith(`.${d}`);
  if (under("claude.ai") || under("claude.com") || under("anthropic.com")) return "Claude";
  if (under("chatgpt.com") || under("openai.com")) return "ChatGPT";
  if (under("google.com")) return "Gemini";
  return null;
}

export type AuthRequest = { client: OauthClient; redirectUri: string; challenge: string; state?: string };

/**
 * Anfrage prüfen. `fatal`: Absender oder Rücksprung stimmen nicht, dann wird nie
 * weitergeleitet. `back`: an den geprüften Rücksprung zurückmelden.
 */
export async function checkRequest(q: Record<string, unknown>, origin: string): Promise<AuthRequest | { fatal: string } | { back: string }> {
  const s = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : "");
  const client = await findClient(s("client_id"));
  if (!client) return { fatal: "Diese KI ist bei Stundello nicht angemeldet. Trenne die Verbindung dort und verbinde sie neu." };
  const redirectUri = s("redirect_uri");
  if (!redirectUri || !redirectAllowed(client, redirectUri)) return { fatal: "Die Adresse für den Rückweg passt nicht zu dieser KI. Aus Sicherheit geht es hier nicht weiter." };
  const state = s("state").slice(0, 2000) || undefined;
  const fail = (error: string) => ({ back: withParams(redirectUri, { error, state, iss: origin }) });
  if (s("response_type") !== "code") return fail("unsupported_response_type");
  if (s("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(s("code_challenge"))) return fail("invalid_request");
  const resource = s("resource");
  if (resource) {
    let ok = false;
    try { ok = new URL(resource).origin === origin; } catch { ok = false; }
    if (!ok) return fail("invalid_target");
  }
  return { client, redirectUri, challenge: s("code_challenge"), state };
}

export function withParams(uri: string, params: Record<string, string | undefined>): string {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  return u.toString();
}

export async function issueCode(r: AuthRequest, email: string, companyId: string): Promise<string> {
  const code = randomBytes(32).toString("base64url");
  await putJson(codePath(code), { clientId: r.client.id, redirectUri: r.redirectUri, challenge: r.challenge, email, companyId, expiresAt: Date.now() + CODE_TTL_MS } satisfies Code);
  return code;
}

/** Secret aus Basic-Header oder Formular; öffentliche Programme haben keins. */
export function clientAuthed(client: OauthClient, secret: string | undefined): boolean {
  if (!client.secretHash) return true;
  return Boolean(secret) && same(sha(secret as string), client.secretHash);
}

type Grant = { access: string; refresh: string };

export async function redeemCode(client: OauthClient, code: string, verifier: string, redirectUri: string): Promise<Grant | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(code) || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return null;
  let mine: Code | null = null;
  await updateJson<Code>(codePath(code), (c) => {
    mine = null;
    if (!c || c.used) return undefined;
    mine = c;
    return { ...c, used: true };
  });
  const got = mine as Code | null;
  if (!got) return null;
  await deleteJson(codePath(code)).catch(() => undefined);
  if (got.expiresAt < Date.now() || got.clientId !== client.id || got.redirectUri !== redirectUri) return null;
  if (!same(createHash("sha256").update(verifier).digest("base64url"), got.challenge)) return null;
  const [user, company] = await Promise.all([findUser(got.email), companyById(got.companyId)]);
  if (!user || user.blockedAt || !company) return null;
  const refresh = randomBytes(32).toString("hex");
  const { token, record } = await createApiToken(user, company.id, knownHost(got.redirectUri) || client.name, {
    expiresAt: new Date(Date.now() + ACCESS_TTL_S * 1000).toISOString(),
    oauth: { clientId: client.id, refreshHash: sha(refresh), refreshExpiresAt: Date.now() + REFRESH_TTL_MS },
  });
  return { access: token, refresh: `${record.id}.${refresh}` };
}

export async function renew(client: OauthClient, refreshToken: string): Promise<Grant | null> {
  const [id, secret] = refreshToken.split(".");
  if (!isHex(id, 16) || !isHex(secret, 64)) return null;
  const given = sha(secret);
  const refresh = randomBytes(32).toString("hex");
  const token = await rotateOauthToken(id, (t: ApiToken) => {
    const o = t.oauth;
    if (!o || o.clientId !== client.id || o.refreshExpiresAt < Date.now()) return null;
    // Kam die Antwort nicht an, darf der vorige Schlüssel noch kurz einmal erneuern.
    const current = same(given, o.refreshHash);
    const previous = Boolean(o.previousHash) && same(given, o.previousHash as string) && (o.previousUntil || 0) > Date.now();
    if (!current && !previous) return null;
    return {
      expiresAt: new Date(Date.now() + ACCESS_TTL_S * 1000).toISOString(),
      oauth: { clientId: o.clientId, refreshHash: sha(refresh), refreshExpiresAt: Date.now() + REFRESH_TTL_MS, previousHash: given, previousUntil: Date.now() + 60_000 },
    };
  });
  return token ? { access: token, refresh: `${id}.${refresh}` } : null;
}
