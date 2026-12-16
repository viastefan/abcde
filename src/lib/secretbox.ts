import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

/** Vertrauliches verschlüsselt ablegen (AES-256-GCM, Schlüssel aus AUTH_SECRET). Nur auf dem Server. */
const SECRET = process.env.AUTH_SECRET || "tmax-dev-secret-bitte-in-vercel-ersetzen";
const keys = new Map<string, Buffer>();
const keyFor = (use: string) => { let k = keys.get(use); if (!k) keys.set(use, (k = scryptSync(SECRET, `schifta-${use}-v1`, 32))); return k; };

export function seal(use: string, value: unknown): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", keyFor(use), iv);
  const body = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}
export function open<T>(use: string, sealed: string | undefined): T | null {
  if (!sealed) return null;
  try {
    const raw = Buffer.from(sealed, "base64"), d = createDecipheriv("aes-256-gcm", keyFor(use), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8")) as T;
  } catch { return null; }
}
