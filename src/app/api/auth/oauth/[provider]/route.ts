import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { isInviteToken } from "@/lib/invites";
import {
  appBaseUrl,
  appleConfig,
  callbackUrl,
  googleConfig,
  isOAuthProvider,
  OAUTH_STATE_COOKIE,
} from "@/lib/oauth";
import { clientIp, rateLimit } from "@/lib/ratelimit";

/**
 * OAuth-Start: leitet zum Anbieter weiter. Ist der Anbieter nicht
 * konfiguriert (Env-Variablen fehlen), geht es ehrlich zurück zur
 * Anmeldung mit Hinweis — kein toter Link, kein Fake-Login.
 */
export async function GET(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const url = new URL(req.url);
  const from = url.searchParams.get("from") === "register" ? "register" : "login";
  const backTo = `/${from}`;
  // Einladungslink-Kontext: Wer über /einladung/<token> kommt, behält die
  // Einladung durch den ganzen Login — der Callback wendet sie an, und
  // auch die ehrliche „wird eingerichtet"-Rückleitung behält sie.
  const inviteRaw = url.searchParams.get("invite");
  const invite = isInviteToken(inviteRaw) ? inviteRaw : "";
  const inviteQs = invite ? `&invite=${invite}` : "";
  if (!rateLimit(`oauth-start:${clientIp(req)}`, 30, 10 * 60 * 1000)) {
    return NextResponse.redirect(new URL(`${backTo}?oauth=fehler${inviteQs}`, url.origin));
  }

  if (!isOAuthProvider(provider)) {
    return NextResponse.redirect(new URL(backTo, url.origin));
  }
  const configured = provider === "google" ? googleConfig() : appleConfig();
  if (!configured) {
    return NextResponse.redirect(new URL(`${backTo}?oauth=${provider}-off${inviteQs}`, url.origin));
  }

  const state = randomBytes(24).toString("hex");
  const base = appBaseUrl(url.origin);
  const redirectUri = callbackUrl(provider, base);

  const authUrl =
    provider === "google"
      ? "https://accounts.google.com/o/oauth2/v2/auth?" +
        new URLSearchParams({
          client_id: configured.clientId,
          redirect_uri: redirectUri,
          response_type: "code",
          scope: "openid email profile",
          state,
          prompt: "select_account",
        }).toString()
      : "https://appleid.apple.com/auth/authorize?" +
        new URLSearchParams({
          client_id: configured.clientId,
          redirect_uri: redirectUri,
          response_type: "code",
          scope: "name email",
          response_mode: "form_post",
          state,
        }).toString();

  const res = NextResponse.redirect(authUrl);
  // Apple antwortet per form_post (Cross-Site-POST) → State-Cookie braucht
  // dort SameSite=None; Secure. Google kommt per GET zurück → Lax genügt.
  const attrs =
    provider === "apple"
      ? "SameSite=None; Secure"
      : "SameSite=Lax";
  res.headers.append(
    "Set-Cookie",
    `${OAUTH_STATE_COOKIE}=${state}|${from}|${invite}; Path=/; HttpOnly; Max-Age=600; ${attrs}`,
  );
  return res;
}
