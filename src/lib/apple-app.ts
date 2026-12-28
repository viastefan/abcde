import { createHash, timingSafeEqual } from "crypto";
import { findUser, patchUser } from "@/lib/auth";
import { appleAppConfig, appleClientSecret, verifyAppleIdToken, type AppleConfig } from "@/lib/oauth";
import { oauthUser } from "@/lib/oauth-user";
import { open, seal } from "@/lib/secretbox";
import { deleteJson, getJson, putJson } from "@/lib/store";
import type { StoredUser } from "@/lib/types";

/**
 * „Mit Apple anmelden“ in der iPhone-App (28.12.2026, App-Store-Regel 4.8).
 * Die App schickt das von Apple unterschriebene ID-Token und einen Einmal-Code. Wiedererkannt wird die Person an
 * Apples fester Kennung, nicht an der Adresse: Die kann verborgen sein oder sich ändern.
 */
type AppleLink = { email: string; refresh?: string };
const linkPath = (key: string) => `tmax/apple/${key}.json`;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

function sameNonce(raw: string, claim: string | undefined): boolean {
  const a = Buffer.from(sha(raw)), b = Buffer.from(claim || "");
  return raw.length >= 32 && a.length === b.length && timingSafeEqual(a, b);
}

async function applePost(cfg: AppleConfig, path: "token" | "revoke", fields: Record<string, string>): Promise<Response> {
  const res = await fetch(`https://appleid.apple.com/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({ client_id: cfg.clientId, client_secret: appleClientSecret(cfg), ...fields }),
  });
  if (!res.ok) throw new Error(`Apple ${path}: ${res.status}`);
  return res;
}

/** Prüft die Anmeldung und liefert das Konto. null = nicht gültig. */
export async function appleAppUser(input: { idToken: string; code: string; nonce: string; name: string }): Promise<StoredUser | null> {
  const cfg = appleAppConfig();
  if (!cfg) return null;
  const claims = await verifyAppleIdToken(input.idToken, cfg.clientId).catch(() => null);
  if (!claims?.sub || !sameNonce(input.nonce, claims.nonce)) return null;

  // Der Schlüssel zum späteren Widerrufen. Ohne ihn keine Anmeldung, sonst bliebe der Zugang nach dem Löschen bestehen.
  const tokens = await applePost(cfg, "token", { grant_type: "authorization_code", code: input.code })
    .then((r) => r.json() as Promise<{ refresh_token?: string }>)
    .catch((e) => { console.error("[apple]", e instanceof Error ? e.message : e); return null; });
  if (!tokens?.refresh_token) return null;

  const key = sha(claims.sub);
  const link = await getJson<AppleLink>(linkPath(key));
  let user = link ? await findUser(link.email) : null;
  if (!user) {
    if (!claims.email || !claims.emailVerified) return null;
    user = await oauthUser({ email: claims.email, name: input.name, provider: "apple" });
  }
  await putJson(linkPath(key), { email: user.email, refresh: seal("apple", tokens.refresh_token) } satisfies AppleLink);
  if (user.appleKey !== key) await patchUser(user.email, (u) => ({ ...u, appleKey: key }));
  return { ...user, appleKey: key };
}

/** Beim Löschen des Kontos: Zugang bei Apple widerrufen, Verweis entfernen. Ein Ausfall bei Apple hält das Löschen nicht auf. */
export async function forgetApple(user: StoredUser): Promise<void> {
  if (!user.appleKey) return;
  const cfg = appleAppConfig();
  const link = await getJson<AppleLink>(linkPath(user.appleKey)).catch(() => null);
  const token = open<string>("apple", link?.refresh);
  if (cfg && token) await applePost(cfg, "revoke", { token, token_type_hint: "refresh_token" }).catch((e) => console.error("[apple]", e instanceof Error ? e.message : e));
  await deleteJson(linkPath(user.appleKey)).catch(() => undefined);
}
