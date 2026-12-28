/**
 * Social Login (Google + Apple) — sauberes OAuth-Gerüst.
 *
 * Konfiguration NUR über Env-Variablen. Ist ein Anbieter nicht konfiguriert,
 * ist er „aus": Die Knöpfe zeigen dann einen ehrlichen Hinweis, und die
 * Start-Route leitet zurück zur Anmeldung — es gibt keine Fake-Logins.
 *
 * Benötigte Variablen:
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
 *   (alternativ GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET)
 *   APPLE_CLIENT_ID (Service-ID), APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (.p8, \n als \\n erlaubt)
 *   NEXT_PUBLIC_APP_URL (Basis-URL für die Redirect-URIs; ohne sie wird die
 *   Request-Herkunft verwendet)
 *
 * Redirect-URIs (bei Google Cloud Console bzw. Apple Developer eintragen):
 *   <Basis>/api/auth/oauth/google/callback
 *   <Basis>/api/auth/oauth/apple/callback
 */
import { createPublicKey, createSign, verify as cryptoVerify } from "crypto";

export type OAuthProvider = "google" | "apple";

export function isOAuthProvider(v: string): v is OAuthProvider {
  return v === "google" || v === "apple";
}

export const OAUTH_STATE_COOKIE = "tmax_oauth_state";

export function appBaseUrl(fallbackOrigin: string): string {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  return fromEnv || fallbackOrigin;
}

export type GoogleConfig = { clientId: string; clientSecret: string };
export type AppleConfig = {
  clientId: string;
  teamId: string;
  keyId: string;
  privateKey: string;
};

export function googleConfig(): GoogleConfig | null {
  // Beide Namen gelten: GOOGLE_CLIENT_* (bisher) und GOOGLE_OAUTH_CLIENT_*
  // (wie in Festag) — so reicht EIN Google-Client für beide Produkte.
  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function appleConfig(): AppleConfig | null {
  const clientId = process.env.APPLE_CLIENT_ID;
  const teamId = process.env.APPLE_TEAM_ID;
  const keyId = process.env.APPLE_KEY_ID;
  const privateKeyRaw = process.env.APPLE_PRIVATE_KEY;
  if (!clientId || !teamId || !keyId || !privateKeyRaw) return null;
  return {
    clientId,
    teamId,
    keyId,
    // In Env-Variablen steht der Schlüssel oft mit literalen \n — zurückwandeln.
    privateKey: privateKeyRaw.replace(/\\n/g, "\n"),
  };
}

/**
 * „Mit Apple anmelden“ in der iPhone-App. Dort ist die Bundle-ID der Empfänger, nicht die Service-ID des Webs.
 * Team, Key-ID und Schlüssel sind Pflicht: Ohne sie ließe sich der Zugang beim Löschen des Kontos nicht widerrufen (Apple 5.1.1(v)).
 */
export function appleAppConfig(): AppleConfig | null {
  const teamId = process.env.APPLE_TEAM_ID, keyId = process.env.APPLE_KEY_ID, key = process.env.APPLE_PRIVATE_KEY;
  if (!teamId || !keyId || !key) return null;
  return { clientId: process.env.APPLE_APP_ID || "de.stundello.app", teamId, keyId, privateKey: key.replace(/\\n/g, "\n") };
}

export function oauthEnabled(provider: OAuthProvider): boolean {
  return provider === "google" ? googleConfig() !== null : appleConfig() !== null;
}

/** Ehrliche Hinweise auf den Anmelde-Screens (aus ?oauth=… der Callbacks). */
export function oauthNoticeFor(param: string | undefined): string | null {
  switch (param) {
    case "google-off":
      return "Google-Anmeldung wird gerade eingerichtet — bitte noch per E-Mail anmelden.";
    case "apple-off":
      return "Apple-Anmeldung wird gerade eingerichtet — bitte noch per E-Mail anmelden.";
    case "fehler":
      return "Die Anmeldung über den Anbieter hat nicht geklappt — bitte per E-Mail versuchen.";
    default:
      return null;
  }
}

export function callbackUrl(provider: OAuthProvider, base: string): string {
  return `${base}/api/auth/oauth/${provider}/callback`;
}

/* ── Apple: Client-Secret ist ein kurzlebiges ES256-JWT ────────────────── */

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export function appleClientSecret(cfg: AppleConfig): string {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "ES256", kid: cfg.keyId, typ: "JWT" };
  const payload = {
    iss: cfg.teamId,
    iat: now,
    exp: now + 600,
    aud: "https://appleid.apple.com",
    sub: cfg.clientId,
  };
  const data = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  const signer = createSign("SHA256");
  signer.update(data);
  const signature = signer.sign({ key: cfg.privateKey, dsaEncoding: "ieee-p1363" });
  return `${data}.${base64url(signature)}`;
}

/* ── Apple: ID-Token gegen Apples öffentliche Schlüssel prüfen ─────────── */

type Jwk = { kid: string; kty: string; n: string; e: string; alg?: string; use?: string };

let jwksCache: { keys: Jwk[]; at: number } | null = null;

async function appleJwks(): Promise<Jwk[]> {
  if (jwksCache && Date.now() - jwksCache.at < 60 * 60 * 1000) return jwksCache.keys;
  const res = await fetch("https://appleid.apple.com/auth/keys", {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error("Apple JWKS nicht erreichbar");
  const data = (await res.json()) as { keys: Jwk[] };
  jwksCache = { keys: data.keys, at: Date.now() };
  return data.keys;
}

export type AppleIdClaims = { sub: string; email?: string; emailVerified: boolean; nonce?: string };

export async function verifyAppleIdToken(idToken: string, clientId: string): Promise<AppleIdClaims> {
  const [headB64, payloadB64, sigB64] = idToken.split(".");
  if (!headB64 || !payloadB64 || !sigB64) throw new Error("ID-Token unvollständig");
  const header = JSON.parse(Buffer.from(headB64, "base64url").toString("utf8")) as { kid: string; alg: string };
  const keys = await appleJwks();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("Apple-Schlüssel nicht gefunden");
  const key = createPublicKey({ key: { kty: jwk.kty, n: jwk.n, e: jwk.e }, format: "jwk" });
  const ok = cryptoVerify(
    "RSA-SHA256",
    Buffer.from(`${headB64}.${payloadB64}`),
    key,
    Buffer.from(sigB64, "base64url"),
  );
  if (!ok) throw new Error("ID-Token-Signatur ungültig");
  const claims = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
    iss: string;
    aud: string;
    exp: number;
    sub: string;
    email?: string;
    email_verified?: boolean | string;
    nonce?: string;
  };
  if (claims.iss !== "https://appleid.apple.com") throw new Error("Falscher Aussteller");
  if (claims.aud !== clientId) throw new Error("Falsche Zielgruppe");
  if (!claims.exp || claims.exp < Math.floor(Date.now() / 1000)) throw new Error("ID-Token abgelaufen");
  return {
    sub: claims.sub,
    email: claims.email,
    emailVerified: claims.email_verified === true || claims.email_verified === "true",
    nonce: claims.nonce,
  };
}
