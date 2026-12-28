/**
 * Web-Push (Feature-Paket 16:30 Uhr, Teil c): Echte Push-
 * Benachrichtigungen über den Browser/PWA-Kanal — zusätzlich zum
 * In-App-Center und zur Mail. Ablauf Ende-zu-Ende:
 *  1. Der Nutzer aktiviert Push in den Einstellungen (Erlaubnis-
 *     Ablauf im Panel: Berechtigung anfragen → Subscription am
 *     Service Worker anlegen → an /api/push schicken).
 *  2. Subscriptions liegen pro Nutzer (E-Mail) im Store; die
 *     Einstellungen (je Ereignistyp an/aus + Ruhezeiten) daneben.
 *  3. notifyUser() ruft nach dem In-App-Eintrag pushToUser() —
 *     respektiert Typ-Schalter und Ruhezeiten (Europe/Berlin),
 *     tote Subscriptions (404/410) werden entfernt.
 * VAPID-Schlüssel kommen aus der Umgebung (NEXT_PUBLIC_VAPID_PUBLIC_KEY
 * + VAPID_PRIVATE_KEY + VAPID_SUBJECT auf dem Vercel-Projekt). Fehlen
 * sie, meldet pushConfigured() ehrlich false — behauptet wird nichts.
 */
import * as webpush from "web-push";
import { createHash } from "crypto";
import { apnsConfigured, routeOf, sendApns, type IosDevice } from "./apns";
import { KONTAKT_MAIL } from "./kontakt";
import { deleteJson, getJson, listJson, putJson } from "./store";
import type { NotificationKind } from "./types";

export type PushSubscriptionRecord = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
  createdAt: string;
};

export type PushPrefs = {
  /** Master-Schalter. */
  enabled: boolean;
  /** Je Ereignistyp; fehlender Eintrag = an. */
  kinds: Partial<Record<NotificationKind, boolean>>;
  /** Ruhezeiten (Europe/Berlin), z. B. "22:00" bis "06:00". Leer = aus. */
  quietFrom?: string;
  quietTo?: string;
};

const enc = (email: string) => encodeURIComponent(email.toLowerCase());
const subId = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex").slice(0, 24);
export const pushPrefix = (email: string) => `tmax/push/${enc(email)}/`;
const subPath = (email: string, endpoint: string) => `${pushPrefix(email)}sub-${subId(endpoint)}.json`;
const prefsPath = (email: string) => `${pushPrefix(email)}prefs.json`;

export function pushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export async function listSubscriptions(email: string): Promise<PushSubscriptionRecord[]> {
  const all = await listJson<PushSubscriptionRecord & { _kind?: string }>(pushPrefix(email));
  return all.filter((s) => s && typeof s.endpoint === "string" && s.keys);
}

export async function saveSubscription(
  email: string,
  sub: { endpoint: string; keys: { p256dh: string; auth: string } },
  userAgent?: string,
): Promise<void> {
  const record: PushSubscriptionRecord = {
    endpoint: sub.endpoint,
    keys: sub.keys,
    userAgent: userAgent?.slice(0, 160),
    createdAt: new Date().toISOString(),
  };
  await putJson(subPath(email, sub.endpoint), record);
}

export async function removeSubscription(email: string, endpoint: string): Promise<void> {
  await deleteJson(subPath(email, endpoint));
}

export async function getPushPrefs(email: string): Promise<PushPrefs> {
  const stored = await getJson<PushPrefs>(prefsPath(email)).catch(() => null);
  return {
    enabled: stored?.enabled !== false,
    kinds: stored?.kinds || {},
    quietFrom: stored?.quietFrom || "",
    quietTo: stored?.quietTo || "",
  };
}

export async function savePushPrefs(email: string, prefs: PushPrefs): Promise<void> {
  await putJson(prefsPath(email), prefs);
}

function inQuietHours(prefs: PushPrefs, now = new Date()): boolean {
  if (!prefs.quietFrom || !prefs.quietTo) return false;
  const berlin = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  const [h, m] = berlin.split(":").map(Number);
  const cur = h * 60 + m;
  const [fh, fm] = prefs.quietFrom.split(":").map(Number);
  const [th, tm] = prefs.quietTo.split(":").map(Number);
  const from = fh * 60 + fm;
  const to = th * 60 + tm;
  return from <= to ? cur >= from && cur < to : cur >= from || cur < to;
}

let vapidReady = false;
function ensureVapid(): boolean {
  if (!pushConfigured()) return false;
  if (!vapidReady) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || `mailto:${KONTAKT_MAIL}`,
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
    vapidReady = true;
  }
  return true;
}

export async function listIosDevices(email: string): Promise<IosDevice[]> {
  return (await listJson<IosDevice>(pushPrefix(email))).filter((d) => d && d.ios === true && typeof d.token === "string");
}

/** iPhones: nur Geräte, deren Anmeldung noch gilt. Die Schicht-Erinnerung plant die App selbst. */
async function pushToIos(email: string, m: { kind: string; title: string; body: string }): Promise<number> {
  if (!apnsConfigured() || m.kind === "shift.reminder") return 0;
  const devices = await listIosDevices(email);
  if (!devices.length) return 0;
  const [{ findUser }, { countBoxes, listNotifications }, { removeIosDevice }] = await Promise.all([import("./auth"), import("./notify"), import("./apns")]);
  const user = await findUser(email);
  const sids = new Set((await listJson<{ sid: string }>(`tmax/sessions/${encodeURIComponent(email)}/`)).map((x) => x.sid));
  const good = user ? devices.filter((d) => d.epoch === (user.sessionEpoch || 0) && (!d.sid || sids.has(d.sid))) : [];
  for (const d of devices) if (!good.includes(d)) await removeIosDevice(email, d.token);
  if (!good.length) return 0;
  const badge = countBoxes(await listNotifications(email)).unread;
  return sendApns(email, good, { ...m, route: routeOf(m.kind), badge });
}

/**
 * Push an alle Geräte eines Nutzers. Gibt die Zahl zugestellter
 * Pushes zurück; 0 auch bei „nicht eingerichtet/aus/Ruhezeit" —
 * der In-App-Eintrag bleibt in jedem Fall die Wahrheit.
 */
export async function pushToUser(opts: {
  userEmail: string;
  kind: NotificationKind;
  title: string;
  body: string;
  url?: string;
  /** Eigene Kennung am Gerät: Mitteilungen mit verschiedener Kennung ersetzen sich nicht. */
  tag?: string;
  /** Wie lange der Push auf ein ausgeschaltetes Gerät wartet, in Sekunden. */
  ttl?: number;
}): Promise<number> {
  const web = ensureVapid();
  if (!web && !apnsConfigured()) return 0;
  const email = opts.userEmail.toLowerCase();
  const prefs = await getPushPrefs(email);
  if (!prefs.enabled) return 0;
  if (prefs.kinds[opts.kind] === false) return 0;
  if (inQuietHours(prefs)) return 0;
  const ios = await pushToIos(email, opts);
  const subs = web ? await listSubscriptions(email) : [];
  if (!subs.length) return ios;
  const payload = JSON.stringify({
    title: opts.title.slice(0, 90),
    body: opts.body.slice(0, 180),
    url: opts.url || "/app",
    kind: opts.kind,
    ...(opts.tag ? { tag: opts.tag } : {}),
  });
  let sent = ios;
  for (const sub of subs) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, {
        TTL: opts.ttl || 60 * 60 * 6,
      });
      sent += 1;
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) {
        await removeSubscription(email, sub.endpoint).catch(() => undefined);
      }
    }
  }
  return sent;
}

/** Test-Push aus den Einstellungen — umgeht Ruhezeiten + Typ-Schalter
 *  bewusst NICHT den Master-Schalter/die Subscription selbst. */
export async function sendTestPush(email: string): Promise<number> {
  const web = ensureVapid();
  const subs = web ? await listSubscriptions(email.toLowerCase()) : [];
  let sent = await pushToIos(email.toLowerCase(), { kind: "test", title: "Push läuft", body: "So kommen deine Benachrichtigungen ab jetzt an." });
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: sub.keys },
        JSON.stringify({
          title: "Stundello Push läuft ✓",
          body: "So kommen deine Benachrichtigungen ab jetzt an.",
          url: "/app",
          kind: "test",
        }),
        { TTL: 600 },
      );
      sent += 1;
    } catch {
      /* tote Subscription räumt der reguläre Versand weg */
    }
  }
  return sent;
}
