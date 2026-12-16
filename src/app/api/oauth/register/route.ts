import { cleanRedirect, CORS, oauthError, preflight, registerClient } from "@/lib/mcp/oauth";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";

/** RFC 7591: Claude, ChatGPT und Gemini melden sich selbst an. Das gibt noch keinen Zugriff, den erlaubt erst die Person. */
export async function POST(req: Request) {
  // Die großen Anbieter kommen mit wenigen Adressen, deshalb großzügig.
  if (!(await rateLimitOk(`oauth-reg:${clientIp(req)}`, 300, 3600_000))) return oauthError("temporarily_unavailable", "Too many registrations.", 429);
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const uris = Array.isArray(b?.redirect_uris) ? b.redirect_uris.slice(0, 10).map(cleanRedirect) : [];
  if (!uris.length || uris.some((u) => !u)) return oauthError("invalid_redirect_uri", "redirect_uris must be https, loopback http or an app scheme.");
  const method = b?.token_endpoint_auth_method ?? "client_secret_basic";
  if (method !== "none" && method !== "client_secret_post" && method !== "client_secret_basic") return oauthError("invalid_client_metadata", "Unsupported token_endpoint_auth_method.");
  const name = (typeof b?.client_name === "string" ? b.client_name : "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "KI";
  const { client, secret } = await registerClient({ name, redirectUris: uris as string[], withSecret: method !== "none" });
  return Response.json({
    client_id: client.id,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
    client_name: client.name,
    redirect_uris: client.redirectUris,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: method,
    scope: "schifta",
  }, { status: 201, headers: CORS });
}
export const OPTIONS = preflight;
