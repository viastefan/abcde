import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { deleteJson, getJson, putJson } from "./store";

/**
 * Anmeldung mit Google in der iPhone-App: Der Anbieter läuft im Browser-Fenster
 * des Systems, zurück kommt ein Einmal-Code (2 Minuten). Einlösen kann ihn nur,
 * wer den Schlüssel kennt, aus dem die App vorher die Prüfsumme gebildet hat.
 */
const sha = (s: string) => createHash("sha256").update(s).digest();
const path = (code: string) => `tmax/app-login/${sha(code).toString("hex")}.json`;

export async function appLoginCode(email: string, challenge: string): Promise<string> {
  const code = randomBytes(32).toString("hex");
  await putJson(path(code), { email, challenge, until: Date.now() + 120_000 });
  return code;
}

export async function redeemAppLogin(code: string, verifier: string): Promise<string | null> {
  if (!/^[0-9a-f]{64}$/.test(code) || verifier.length < 43 || verifier.length > 128) return null;
  const rec = await getJson<{ email: string; challenge: string; until: number }>(path(code));
  if (!rec) return null;
  await deleteJson(path(code));
  const want = Buffer.from(rec.challenge), got = Buffer.from(sha(verifier).toString("base64url"));
  return rec.until > Date.now() && want.length === got.length && timingSafeEqual(want, got) ? rec.email : null;
}
