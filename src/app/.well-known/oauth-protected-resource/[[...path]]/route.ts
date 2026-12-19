import { CORS, preflight } from "@/lib/mcp/oauth";

/** RFC 9728: Wo sich eine fremde KI für /api/mcp anmeldet. */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return Response.json({ resource: `${origin}/api/mcp`, authorization_servers: [origin], scopes_supported: ["schifta"], bearer_methods_supported: ["header"], resource_name: "Stundello" }, { headers: CORS });
}
export const OPTIONS = preflight;
