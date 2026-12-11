/**
 * Edge-sichere Zwillinge der Session-Token-Logik aus auth.ts (gleiches
 * Format: base64url(JSON).base64url(HMAC-SHA256)), nur mit WebCrypto —
 * die Middleware läuft in der Edge-Runtime ohne Node-crypto.
 * Genutzt ausschließlich für die Session-Rotation in der Middleware.
 */
import type { SessionUser } from "./types";

const SECRET = process.env.AUTH_SECRET || "tmax-dev-secret-bitte-in-vercel-ersetzen";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 Tage, wie in auth.ts

function b64urlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export type TokenData = { user: SessionUser; iat: number | null; exp: number };

export async function parseTokenEdge(token: string | undefined): Promise<TokenData | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const key = await hmacKey();
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      b64urlDecode(sig) as BufferSource,
      new TextEncoder().encode(body),
    );
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(b64urlDecode(body))) as {
      id: string;
      email: string;
      name: string;
      role?: SessionUser["role"];
      epoch?: number;
      demo?: boolean;
      sid?: string;
      iat?: number;
      exp: number;
    };
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    return {
      user: { id: data.id, email: data.email, name: data.name, role: data.role || "solo", epoch: data.epoch || 0, demo: data.demo || undefined, sid: data.sid || undefined },
      iat: typeof data.iat === "number" ? data.iat : null,
      exp: data.exp,
    };
  } catch {
    return null;
  }
}

export async function createTokenEdge(user: SessionUser): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const body = b64urlEncode(
    new TextEncoder().encode(JSON.stringify({ ...user, iat: now, exp: now + SESSION_TTL_SECONDS })),
  );
  const key = await hmacKey();
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return `${body}.${b64urlEncode(new Uint8Array(sig))}`;
}
