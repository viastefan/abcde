import { randomUUID, timingSafeEqual } from "crypto";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { findUser, saveUser } from "@/lib/auth";
import { appLoginCode } from "@/lib/app-login";
import { createDeviceSession } from "@/lib/sessions";
import { acceptInvite, isInviteToken } from "@/lib/invites";
import {
  appBaseUrl,
  appleClientSecret,
  appleConfig,
  callbackUrl,
  googleConfig,
  isOAuthProvider,
  OAUTH_STATE_COOKIE,
  verifyAppleIdToken,
  type OAuthProvider,
} from "@/lib/oauth";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { decodeSource } from "@/lib/source";
import type { Source, StoredUser } from "@/lib/types";

/**
 * OAuth-Callback: Code gegen Identität tauschen, Nutzer finden oder
 * anlegen und dieselbe signierte Session vergeben wie beim E-Mail-Login.
 * Jeder Fehler landet ehrlich auf der Anmeldung (?oauth=fehler).
 */

function fail(origin: string, from: string) {
  if (from.startsWith("app:")) return NextResponse.redirect("schifta://auth?error=1");
  return NextResponse.redirect(new URL(`/${from}?oauth=fehler`, origin));
}

async function stateOk(
  stateParam: string | null,
): Promise<{ ok: boolean; from: string; invite: string; source?: Source }> {
  const jar = await cookies();
  const raw = jar.get(OAUTH_STATE_COOKIE)?.value || "";
  const [expected, fromRaw, inviteRaw, sourceRaw] = raw.split("|");
  const from = fromRaw === "register" || /^app:[\w-]{43}$/.test(fromRaw || "") ? fromRaw : "login";
  const invite = isInviteToken(inviteRaw) ? inviteRaw : "";
  // Herkunft aus dem State-Cookie (vom Start-Link übernommen, bereinigt).
  const source = decodeSource(sourceRaw);
  // State zeitkonstant vergleichen (wie die Session-Signatur in auth.ts) —
  // kein Timing-Leck auf den CSRF-State.
  const expectedBuf = Buffer.from(expected || "");
  const givenBuf = Buffer.from(stateParam || "");
  const ok =
    expectedBuf.length > 0 &&
    expectedBuf.length === givenBuf.length &&
    timingSafeEqual(expectedBuf, givenBuf);
  return { ok, from, invite, source };
}

type OAuthProfile = {
  email: string;
  name: string;
  /** Profilbild des Anbieters (nur Google liefert eins; Apple nicht). */
  avatarUrl?: string;
  provider: OAuthProvider;
  /** Einladungslink-Token aus dem State-Cookie (Beitritt nach dem Login). */
  invite?: string;
  /** Herkunft des Besuchs aus dem State-Cookie (Lead-Messung). */
  source?: Source;
};

async function signIn(origin: string, profile: OAuthProfile, from = "login") {
  const cleanEmail = profile.email.trim().toLowerCase();
  const cleanName = profile.name.trim().slice(0, 80);
  let user = await findUser(cleanEmail);
  if (!user) {
    user = {
      id: randomUUID(),
      name: cleanName || cleanEmail.split("@")[0],
      email: cleanEmail,
      // Kein Passwort: Anmeldung läuft nur über den Anbieter. Der
      // Passwort-Check schlägt mit leerem Hash immer fehl (auth.ts).
      passwordHash: "",
      // Wie bei der E-Mail-Registrierung: Direkt-Anmeldung = immer
      // Firmen-Inhaber (Admin); Mitarbeiter/Clients nur per Einladung.
      role: "lead",
      avatarUrl: profile.avatarUrl,
      oauthProvider: profile.provider,
      // Herkunft des ersten Besuchs (Lead-Messung), falls mitgekommen.
      source: profile.source,
      createdAt: new Date().toISOString(),
    } satisfies StoredUser;
    await saveUser(user);
  } else {
    // Profil-Übernahme: Daten aus dem Anbieter-Konto ins Stundello-Profil
    // füllen — Bild übernehmen/aktualisieren (gleicher Anbieter), Name
    // nur, solange er noch der E-Mail-Platzhalter ist.
    let changed = false;
    if (profile.avatarUrl && user.avatarUrl !== profile.avatarUrl) {
      user.avatarUrl = profile.avatarUrl;
      changed = true;
    }
    if (!user.oauthProvider) {
      user.oauthProvider = profile.provider;
      changed = true;
    }
    if (cleanName && (!user.name || user.name === cleanEmail.split("@")[0])) {
      user.name = cleanName;
      changed = true;
    }
    // Herkunft nachtragen, solange am Konto noch keine steht.
    if (profile.source && !user.source) {
      user.source = profile.source;
      changed = true;
    }
    if (changed) await saveUser(user);
  }

  // In der App: statt Cookie ein Einmal-Code, den nur diese App einlösen kann.
  if (from.startsWith("app:")) return NextResponse.redirect(`schifta://auth?code=${await appLoginCode(user.email, from.slice(4))}`);

  // Einladungslink + Social Login kombiniert: Die Einladung wird direkt
  // nach der Anmeldung angewendet — Firma + Rolle kommen aus dem Link.
  let target = "/app";
  if (profile.invite) {
    const accepted = await acceptInvite(user, profile.invite, profile.source).catch(() => null);
    if (!accepted?.ok && accepted?.reason !== "own-company") {
      // Link abgelaufen/widerrufen: ehrlich auf der Einladungsseite zeigen.
      target = `/einladung/${profile.invite}`;
    }
  }

  const { cookie } = await createDeviceSession(user, (await headers()).get("user-agent"));
  const res = NextResponse.redirect(new URL(target, origin));
  res.headers.append("Set-Cookie", cookie);
  res.headers.append("Set-Cookie", `${OAUTH_STATE_COOKIE}=; Path=/; HttpOnly; Max-Age=0`);
  return res;
}

async function handleGoogle(req: Request, url: URL): Promise<NextResponse> {
  const cfg = googleConfig();
  if (!cfg) return fail(url.origin, "login");
  const { ok, from, invite, source } = await stateOk(url.searchParams.get("state"));
  const code = url.searchParams.get("code");
  if (!ok || !code || url.searchParams.get("error")) return fail(url.origin, from);

  const redirectUri = callbackUrl("google", appBaseUrl(url.origin));
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    // Zeitlimit (Logik-Härtung 11.12.2026): Ohne Abbruch-Signal hängt ein
    // nicht antwortender Anbieter-Endpunkt den Login unbegrenzt auf —
    // jetzt ehrlicher Fehler nach 10 s statt endlosem Warten.
    signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  }).catch(() => null);
  if (!tokenRes?.ok) return fail(url.origin, from);
  const tokens = (await tokenRes.json()) as { access_token?: string };
  if (!tokens.access_token) return fail(url.origin, from);

  const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!infoRes?.ok) return fail(url.origin, from);
  const info = (await infoRes.json()) as {
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
  if (!info.email || info.email_verified !== true) return fail(url.origin, from);
  return signIn(url.origin, {
    email: info.email,
    name: info.name || "",
    avatarUrl: typeof info.picture === "string" && info.picture.startsWith("https://") ? info.picture : undefined,
    provider: "google",
    invite,
    source,
  }, from);
}

async function handleApple(req: Request, url: URL): Promise<NextResponse> {
  const cfg = appleConfig();
  if (!cfg) return fail(url.origin, "login");
  const form = await req.formData().catch(() => null);
  const code = String(form?.get("code") || "");
  const stateParam = String(form?.get("state") || "") || null;
  const { ok, from, invite, source } = await stateOk(stateParam);
  if (!ok || !code || form?.get("error")) return fail(url.origin, from);

  const redirectUri = callbackUrl("apple", appBaseUrl(url.origin));
  const tokenRes = await fetch("https://appleid.apple.com/auth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: appleClientSecret(cfg),
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    }),
  }).catch(() => null);
  if (!tokenRes?.ok) return fail(url.origin, from);
  const tokens = (await tokenRes.json()) as { id_token?: string };
  if (!tokens.id_token) return fail(url.origin, from);

  let claims;
  try {
    claims = await verifyAppleIdToken(tokens.id_token, cfg.clientId);
  } catch {
    return fail(url.origin, from);
  }
  if (!claims.email || !claims.emailVerified) return fail(url.origin, from);

  // Apple schickt den Namen nur bei der allerersten Zustimmung (user-Feld).
  let name = "";
  const userField = form?.get("user");
  if (typeof userField === "string" && userField) {
    try {
      const parsed = JSON.parse(userField) as { name?: { firstName?: string; lastName?: string } };
      name = [parsed.name?.firstName, parsed.name?.lastName].filter(Boolean).join(" ");
    } catch {
      name = "";
    }
  }
  // Apple liefert kein Profilbild — nur Name (erste Zustimmung) + E-Mail.
  return signIn(url.origin, { email: claims.email, name, provider: "apple", invite, source }, from);
}

export async function GET(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const url = new URL(req.url);
  if (!isOAuthProvider(provider) || provider !== "google") return fail(url.origin, "login");
  if (!(await rateLimitOk(`oauth:${clientIp(req)}`, 30, 10 * 60 * 1000))) return fail(url.origin, "login");
  return handleGoogle(req, url);
}

export async function POST(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const url = new URL(req.url);
  if (!isOAuthProvider(provider) || (provider as OAuthProvider) !== "apple") return fail(url.origin, "login");
  if (!(await rateLimitOk(`oauth:${clientIp(req)}`, 30, 10 * 60 * 1000))) return fail(url.origin, "login");
  return handleApple(req, url);
}
