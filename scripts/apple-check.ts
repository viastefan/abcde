/** Prüft „Mit Apple anmelden“ der iPhone-App gegen ein nachgebautes Apple: `npx tsx scripts/apple-check.ts`. Echte Server fragt es nie. */
import { createHash, generateKeyPairSync, sign } from "crypto";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import Module from "module";
import { join } from "path";

// Außerhalb einer Anfrage gibt es keine Cookies (lib/gutschein.ts fragt danach).
const lader = Module as unknown as { _load: (name: string, ...rest: unknown[]) => unknown }, echt = lader._load;
lader._load = (name, ...rest) => (name === "next/headers" ? { cookies: async () => ({ get: () => undefined }) } : echt(name, ...rest));

process.env.SCHIFTA_DATA_BACKEND = "local";
process.env.SCHIFTA_DATA_DIR = mkdtempSync(join(tmpdir(), "apple-check-"));
const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 }), ec = generateKeyPairSync("ec", { namedCurve: "P-256" });
process.env.APPLE_TEAM_ID = "TEAM";
process.env.APPLE_KEY_ID = "KEY";
process.env.APPLE_PRIVATE_KEY = String(ec.privateKey.export({ type: "pkcs8", format: "pem" })).replace(/\n/g, "\\n");

const revoked: string[] = [];
globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
  const u = String(url), body = new URLSearchParams(String(init?.body || ""));
  if (u.endsWith("/auth/keys")) return Response.json({ keys: [{ ...rsa.publicKey.export({ format: "jwk" }), kid: "k1" }] });
  if (u.endsWith("/auth/token")) return body.get("code") === "gut" && body.get("client_id") === "de.stundello.app" ? Response.json({ refresh_token: "erneuern" }) : new Response("", { status: 400 });
  if (u.endsWith("/auth/revoke")) { revoked.push(String(body.get("token"))); return new Response(""); }
  throw new Error(`unerwartet: ${u}`);
}) as typeof fetch;

const nonce = "n".repeat(64), b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
function token(over: Record<string, unknown> = {}, key = rsa.privateKey): string {
  const data = `${b64({ alg: "RS256", kid: "k1" })}.${b64({ iss: "https://appleid.apple.com", aud: "de.stundello.app", exp: Date.now() / 1000 + 600, sub: "person-1", email: "abc@privaterelay.appleid.com", email_verified: "true", nonce: createHash("sha256").update(nonce).digest("hex"), ...over })}`;
  return `${data}.${sign("RSA-SHA256", Buffer.from(data), key).toString("base64url")}`;
}

async function main() {
  const { appleAppUser, forgetApple } = await import("../src/lib/apple-app");
  const { findUser } = await import("../src/lib/auth");
  let bad = 0;
  const check = (name: string, ok: boolean) => { if (!ok) bad++; console.log(ok ? "✓" : "✗", name); };
  const go = (over: Partial<Parameters<typeof appleAppUser>[0]> = {}) => appleAppUser({ idToken: token(), code: "gut", nonce, name: "Lena Hofer", ...over });

  check("fremde Unterschrift abgelehnt", (await go({ idToken: token({}, generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey) })) === null);
  check("andere App abgelehnt", (await go({ idToken: token({ aud: "de.fremd.app" }) })) === null);
  check("abgelaufen abgelehnt", (await go({ idToken: token({ exp: 1 }) })) === null);
  check("falsche Einmal-Zahl abgelehnt", (await go({ nonce: "x".repeat(64) })) === null);
  check("falscher Code abgelehnt", (await go({ code: "schlecht" })) === null);
  check("unbestätigte Adresse abgelehnt", (await go({ idToken: token({ email_verified: "false" }) })) === null);
  check("bis hier kein Konto angelegt", (await findUser("abc@privaterelay.appleid.com")) === null);
  const first = await go();
  check("neues Konto mit Namen", first?.name === "Lena Hofer" && first.email === "abc@privaterelay.appleid.com");
  const again = await go({ idToken: token({ email: "neu@beispiel.de" }), name: "" });
  check("dieselbe Person trotz neuer Adresse", again?.id === first?.id && again?.name === "Lena Hofer");
  const saved = await findUser("abc@privaterelay.appleid.com");
  check("Verweis am Konto gespeichert", Boolean(saved?.appleKey));
  await forgetApple(saved!);
  check("beim Löschen bei Apple widerrufen", revoked.join() === "erneuern");
  process.exit(bad ? 1 : 0);
}
void main();
