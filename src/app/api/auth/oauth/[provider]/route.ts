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
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { encodeSource, sourceFromQuery } from "@/lib/source";

/**
 * OAuth-Start: leitet zum Anbieter weiter. Ist der Anbieter nicht
 * konfiguriert (Env-Variablen fehlen), geht es ehrlich zurück zur
 * Anmeldung mit Hinweis — kein toter Link, kein Fake-Login.
 */
export async function GET(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const url = new URL(req.url);
  // Aus der iPhone-App (ASWebAuthenticationSession): zurück geht es über
  // schifta://auth, der Schlüssel dazu (PKCE) liegt nur in der App.
  const ch = url.searchParams.get("ch") || "";
  const app = url.searchParams.get("from") === "app" && /^[\w-]{43}$/.test(ch);
  const from = app ? `app:${ch}` : url.searchParams.get("from") === "register" ? "register" : "login";
  const backTo = `/${app ? "login" : from}`;
  // Einladungslink-Kontext: Wer über /einladung/<token> kommt, behält die
  // Einladung durch den ganzen Login — der Callback wendet sie an, und
  // auch die ehrliche „wird eingerichtet"-Rückleitung behält sie.
  const inviteRaw = url.searchParams.get("invite");
  const invite = isInviteToken(inviteRaw) ? inviteRaw : "";
  const inviteQs = invite ? `&invite=${invite}` : "";
  // Herkunft des Besuchs (Lead-Messung): Der Client hängt sie an den
  // Start-Link; sie wandert ins State-Cookie, weil die Browser-Erfassung
  // die Anbieter-Weiterleitung nicht überlebt. In der ehrlichen
  // „wird eingerichtet"-Rückleitung bleiben die UTM-Parameter als echte
  // Query-Parameter erhalten, damit die E-Mail-Registrierung sie dort
  // noch erfassen kann.
  const source = sourceFromQuery(url.searchParams);
  const utmQs = source
    ? `&${new URLSearchParams({
        ...(source.utm_source ? { utm_source: source.utm_source } : {}),
        ...(source.utm_medium ? { utm_medium: source.utm_medium } : {}),
        ...(source.utm_campaign ? { utm_campaign: source.utm_campaign } : {}),
      }).toString()}`
    : "";
  if (!(await rateLimitOk(`oauth-start:${clientIp(req)}`, 30, 10 * 60 * 1000))) {
    return NextResponse.redirect(new URL(`${backTo}?oauth=fehler${inviteQs}`, url.origin));
  }

  if (!isOAuthProvider(provider)) {
    return NextResponse.redirect(new URL(backTo, url.origin));
  }
  const configured = provider === "google" ? googleConfig() : appleConfig();
  if (!configured) {
    if (app) return NextResponse.redirect("schifta://auth?error=off");
    return NextResponse.redirect(new URL(`${backTo}?oauth=${provider}-off${inviteQs}${utmQs}`, url.origin));
  }

  // Start und Rückweg müssen auf derselben Adresse liegen, sonst fehlt dort das State-Cookie.
  const home = appBaseUrl(url.origin);
  if (process.env.NODE_ENV === "production" && home !== url.origin && url.searchParams.get("hop") !== "1") {
    const there = new URL(url.pathname + url.search, home);
    there.searchParams.set("hop", "1");
    return NextResponse.redirect(there);
  }

  const state = randomBytes(24).toString("hex");
  const hintRaw = (url.searchParams.get("hint") || "").trim().slice(0, 120);
  const hint = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(hintRaw) ? hintRaw : "";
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
          // Bekannte Adresse aus dem Formular vorschlagen (nur wenn gültig).
          ...(hint ? { login_hint: hint } : {}),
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
    `${OAUTH_STATE_COOKIE}=${state}|${from}|${invite}${source ? `|${encodeSource(source)}` : ""}; Path=/; HttpOnly; Max-Age=600; ${attrs}`,
  );
  return res;
}
