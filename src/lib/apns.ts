/**
 * Push direkt über Apple (APNs) für die iPhone-App (16.12.2026). Weg:
 *  1. Die App fragt die Erlaubnis, bekommt von Apple ein Geräte-Token und
 *     schickt es an /api/push (action „ios.subscribe").
 *  2. pushToUser() in lib/push.ts prüft Schalter und Ruhezeit und ruft hier
 *     sendApns() auf. Tokens, die Apple nicht mehr kennt, fliegen raus.
 * Schlüssel nur aus der Umgebung: APNS_KEY_ID, APNS_PRIVATE_KEY (Inhalt der
 * .p8-Datei), APNS_TEAM_ID (sonst APPLE_TEAM_ID). Fehlen sie, meldet
 * apnsConfigured() ehrlich false und die App zeigt die Schalter nicht.
 */
import { createHash, createPrivateKey, sign } from "crypto";
import { connect, type ClientHttp2Session } from "http2";
import { deleteJson, getJson, putJson } from "./store";

export type IosDevice = { token: string; sandbox: boolean; topic: string; epoch: number; /** Anmeldung, zu der das iPhone gehört; abgemeldet heißt: kein Push mehr. */ sid?: string; createdAt: string; ios: true };

const enc = (email: string) => encodeURIComponent(email.toLowerCase());
const hash = (token: string) => createHash("sha256").update(token).digest("hex").slice(0, 24);
const devicePath = (email: string, token: string) => `tmax/push/${enc(email)}/ios-${hash(token)}.json`;
/** Ein iPhone gehört immer nur zu einem Konto: hier steht, zu welchem. */
const ownerPath = (token: string) => `tmax/push-owner/${hash(token)}.json`;

const TOPIC = "de.stundello.app";
const teamId = () => (process.env.APNS_TEAM_ID || process.env.APPLE_TEAM_ID || "").trim();
const keyText = () => (process.env.APNS_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
export const apnsConfigured = () => Boolean(process.env.APNS_KEY_ID && teamId() && keyText());

export const isApnsToken = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64,200}$/i.test(v);

export async function saveIosDevice(email: string, token: string, sandbox: boolean, epoch: number, sid?: string): Promise<void> {
  const before = await getJson<{ email: string }>(ownerPath(token));
  if (before && before.email !== email.toLowerCase()) await deleteJson(devicePath(before.email, token)).catch(() => undefined);
  await putJson(ownerPath(token), { email: email.toLowerCase() });
  const record: IosDevice = { token, sandbox, topic: TOPIC, epoch, ...(sid ? { sid } : {}), createdAt: new Date().toISOString(), ios: true };
  await putJson(devicePath(email, token), record);
}

export async function removeIosDevice(email: string, token: string): Promise<void> {
  await deleteJson(devicePath(email, token)).catch(() => undefined);
  const owner = await getJson<{ email: string }>(ownerPath(token));
  if (owner?.email === email.toLowerCase()) await deleteJson(ownerPath(token)).catch(() => undefined);
}

let jwt = { text: "", at: 0 };
/** Ausweis für Apple: gilt eine Stunde, Apple mag ihn nicht öfter als alle 20 Minuten neu. */
function bearer(): string {
  if (jwt.text && Date.now() - jwt.at < 40 * 60_000) return jwt.text;
  const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const head = `${b64({ alg: "ES256", kid: process.env.APNS_KEY_ID!.trim() })}.${b64({ iss: teamId(), iat: Math.floor(Date.now() / 1000) })}`;
  const sig = sign("sha256", Buffer.from(head), { key: createPrivateKey(keyText()), dsaEncoding: "ieee-p1363" }).toString("base64url");
  jwt = { text: `${head}.${sig}`, at: Date.now() };
  return jwt.text;
}

function post(session: ClientHttp2Session, device: IosDevice, body: string, collapse?: string): Promise<{ status: number; reason: string }> {
  return new Promise((ok) => {
    const req = session.request({
      ":method": "POST",
      ":path": `/3/device/${device.token}`,
      authorization: `bearer ${bearer()}`,
      "apns-topic": device.topic,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(Math.floor(Date.now() / 1000) + 6 * 3600),
      ...(collapse ? { "apns-collapse-id": collapse.slice(0, 64) } : {}),
    });
    let status = 0, text = "";
    req.setEncoding("utf8");
    req.setTimeout(8000, () => req.close());
    req.on("response", (h) => { status = Number(h[":status"]) || 0; });
    req.on("data", (c) => { text += c; });
    req.on("error", () => ok({ status: 0, reason: "Verbindung" }));
    req.on("close", () => { let reason = ""; try { reason = text ? String(JSON.parse(text).reason || "") : ""; } catch { /* keine JSON-Antwort */ } ok({ status, reason }); });
    req.end(body);
  });
}

export type ApnsMessage = { title: string; body: string; kind: string; route: string; badge?: number; collapse?: string };

/** An alle iPhones einer Person. Liefert, wie viele Apple angenommen hat. */
export async function sendApns(email: string, devices: IosDevice[], m: ApnsMessage): Promise<number> {
  if (!apnsConfigured() || !devices.length) return 0;
  const body = JSON.stringify({
    aps: { alert: { title: m.title.slice(0, 90), body: m.body.slice(0, 180) }, sound: "default", "thread-id": m.kind.split(".")[0], ...(m.badge !== undefined ? { badge: m.badge } : {}) },
    route: m.route,
    kind: m.kind,
  });
  let sent = 0;
  for (const sandbox of [false, true]) {
    const list = devices.filter((d) => d.sandbox === sandbox);
    if (!list.length) continue;
    // APNS_HOST nur für Tests gegen einen nachgebauten Server.
    const session = connect(process.env.APNS_HOST || (sandbox ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com"));
    session.on("error", () => undefined);
    try {
      for (const d of list) {
        const r = await post(session, d, body, m.collapse);
        if (r.status === 200) sent += 1;
        else if (r.status === 410 || r.reason === "BadDeviceToken" || r.reason === "DeviceTokenNotForTopic") await removeIosDevice(email, d.token);
        else console.error("[apns]", r.status, r.reason);
      }
    } finally {
      session.close();
    }
  }
  return sent;
}

/** Wohin ein Tipp auf die Mitteilung führt (Ziele kennt Reminders.swift). */
export function routeOf(kind: string): string {
  if (kind === "chat.message") return "chat";
  if (kind.startsWith("market.")) return "market";
  if (kind === "assignment" || kind.startsWith("plan.") || kind.startsWith("cover.")) return "plan";
  if (kind === "shift.reminder") return "home";
  return "inbox";
}
