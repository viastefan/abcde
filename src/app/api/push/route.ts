import { NextResponse } from "next/server";
import { apnsConfigured, isApnsToken, removeIosDevice, saveIosDevice } from "@/lib/apns";
import { findUser } from "@/lib/auth";
import { currentUser } from "@/lib/session";
import {
  getPushPrefs,
  listIosDevices,
  listSubscriptions,
  pushConfigured,
  removeSubscription,
  savePushPrefs,
  saveSubscription,
  sendTestPush,
  type PushPrefs,
} from "@/lib/push";
import type { NotificationKind } from "@/lib/types";

/**
 * Web-Push-Steuerung (Einstellungen → Benachrichtigungen):
 *  GET  → Status: eingerichtet?, Geräte-Zahl, Einstellungen.
 *  POST action=subscribe   { subscription } — Gerät hinterlegen.
 *  POST action=ios.subscribe / ios.unsubscribe { token, sandbox } — iPhone-App.
 *  POST action=unsubscribe { endpoint } — Gerät entfernen.
 *  POST action=prefs       { prefs } — Typ-Schalter + Ruhezeiten.
 *  POST action=test        — Test-Push an die eigenen Geräte.
 * Alles nur für die eigene Sitzung.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const [subs, ios, prefs] = await Promise.all([listSubscriptions(user.email), listIosDevices(user.email), getPushPrefs(user.email)]);
  return NextResponse.json({
    configured: pushConfigured(),
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null,
    devices: subs.length,
    // iPhone-App: Versand über Apple eingerichtet? Wie viele iPhones hängen dran?
    apple: apnsConfigured(),
    iphones: ios.length,
    prefs,
  });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
    endpoint?: string;
    token?: string;
    sandbox?: boolean;
    prefs?: PushPrefs;
  };

  if (body.action === "ios.subscribe" || body.action === "ios.unsubscribe") {
    if (!isApnsToken(body.token)) return NextResponse.json({ error: "Geräte-Token fehlt." }, { status: 400 });
    if (body.action === "ios.unsubscribe") await removeIosDevice(user.email, body.token.toLowerCase());
    else await saveIosDevice(user.email, body.token.toLowerCase(), body.sandbox === true, (await findUser(user.email))?.sessionEpoch || 0, user.sid);
    return NextResponse.json({ ok: true, apple: apnsConfigured() });
  }

  if (body.action === "subscribe") {
    const sub = body.subscription;
    if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
      return NextResponse.json({ error: "Subscription unvollständig." }, { status: 400 });
    }
    await saveSubscription(
      user.email,
      { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
      req.headers.get("user-agent") || undefined,
    );
    return NextResponse.json({ ok: true, devices: (await listSubscriptions(user.email)).length });
  }

  if (body.action === "unsubscribe") {
    if (!body.endpoint) return NextResponse.json({ error: "Endpoint fehlt." }, { status: 400 });
    await removeSubscription(user.email, body.endpoint);
    return NextResponse.json({ ok: true, devices: (await listSubscriptions(user.email)).length });
  }

  if (body.action === "prefs") {
    const incoming = body.prefs || ({} as PushPrefs);
    const kinds: Partial<Record<NotificationKind, boolean>> = {};
    for (const [k, v] of Object.entries(incoming.kinds || {})) {
      if (typeof v === "boolean") kinds[k as NotificationKind] = v;
    }
    const timeOk = (s?: string) => !s || /^\d{2}:\d{2}$/.test(s);
    const prefs: PushPrefs = {
      enabled: incoming.enabled !== false,
      kinds,
      quietFrom: timeOk(incoming.quietFrom) ? incoming.quietFrom : "",
      quietTo: timeOk(incoming.quietTo) ? incoming.quietTo : "",
    };
    await savePushPrefs(user.email, prefs);
    return NextResponse.json({ ok: true, prefs });
  }

  if (body.action === "test") {
    const sent = await sendTestPush(user.email);
    return NextResponse.json({ ok: sent > 0, sent });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
