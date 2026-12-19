import { ACCESS_TTL_S, clientAuthed, CORS, findClient, oauthError, preflight, redeemCode, renew } from "@/lib/mcp/oauth";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";

/** Code oder Erneuerungs-Schlüssel gegen einen Zugang tauschen. */
export async function POST(req: Request) {
  if (!(await rateLimitOk(`oauth-token:${clientIp(req)}`, 1200, 3600_000))) return oauthError("temporarily_unavailable", "Too many requests.", 429);
  const form = new URLSearchParams(await req.text().catch(() => ""));
  let id = form.get("client_id") || "";
  let secret = form.get("client_secret") || undefined;
  const basic = /^Basic\s+(.+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (basic) {
    const [u, ...p] = Buffer.from(basic, "base64").toString("utf8").split(":");
    try { id = decodeURIComponent(u); secret = decodeURIComponent(p.join(":")); } catch { return oauthError("invalid_client", "Malformed credentials.", 401); }
  }
  const client = await findClient(id);
  if (!client || !clientAuthed(client, secret)) return oauthError("invalid_client", "Unknown client.", 401);
  const type = form.get("grant_type");
  const grant = type === "authorization_code"
    ? await redeemCode(client, form.get("code") || "", form.get("code_verifier") || "", form.get("redirect_uri") || "")
    : type === "refresh_token"
      ? await renew(client, form.get("refresh_token") || "")
      : undefined;
  if (grant === undefined) return oauthError("unsupported_grant_type", "Use authorization_code or refresh_token.");
  if (!grant) return oauthError("invalid_grant", "The code or refresh token is invalid or expired.");
  return Response.json({ access_token: grant.access, token_type: "Bearer", expires_in: ACCESS_TTL_S, refresh_token: grant.refresh, scope: "schifta" }, { headers: CORS });
}
export const OPTIONS = preflight;
