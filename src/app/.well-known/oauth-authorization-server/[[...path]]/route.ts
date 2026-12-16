import { CORS, preflight } from "@/lib/mcp/oauth";

/** RFC 8414: Adressen und Regeln der Anmeldung. */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return Response.json({
    issuer: origin,
    authorization_endpoint: `${origin}/verbinden`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    scopes_supported: ["schifta"],
    authorization_response_iss_parameter_supported: true,
  }, { headers: CORS });
}
export const OPTIONS = preflight;
