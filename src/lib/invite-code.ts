/**
 * Code in der Einladungs-Mail (Stefan, 26.12.2026): Die Einladung nennt gleich einen 6-stelligen Code. Wer ihn
 * auf der Einladungs-Seite eingibt, hat damit seine Adresse bewiesen. Das Konto entsteht im selben Schritt und
 * tritt der Firma bei, ohne zweite Mail.
 *
 * Sicherheit:
 * - Der Code gehört zu genau einer Einladung und zu der Adresse, an die sie ging. Seit 31.12.2026 (M15) gilt er auch ohne den Link:
 *   beim Anmelden mit genau dieser Adresse (nur für neue Konten) und bei „Ich bin angestellt" für ein Konto mit dieser Adresse.
 *   Die Grenzen unten gelten auf allen Wegen zusammen.
 * - Gespeichert wird nur der Hash (HMAC mit AUTH_SECRET über Link, Salz und Code), in einem eigenen Datensatz
 *   neben der Einladung. Keine Schnittstelle gibt ihn aus, auch nicht an die Leitung: sie kennt den Link, aber
 *   nie den Code.
 * - Höchstens 6 Eingaben je Code, dazu höchstens 12 am Tag je Adresse über alle Einladungen. Gezählt wird VOR
 *   dem Vergleich, damit viele gleichzeitige Anfragen die Grenze nicht unterlaufen.
 * - Der Code gilt so lange wie die Einladung (14 Tage, Admin 7) und nur einmal. Jede neue Einladungs-Mail
 *   bringt einen neuen Code, der alte ist damit tot.
 * - Der Code legt nur NEUE Konten an. Gibt es zur Adresse schon ein Konto, meldet er dort niemanden an: dann
 *   geht ein normaler Anmelde-Code (5 Minuten) raus. Ein Code, der zwei Wochen im Postfach liegt, öffnet so
 *   nie ein bestehendes Konto.
 */
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { recordAudit } from "./audit";
import { acceptInvite, inviteByToken, pendingInvitesFor } from "./invites";
import { rateLimitCheck, rateLimitHit } from "./ratelimit";
import { deleteJson, getJson, putJson } from "./store";
import type { Company, CompanyInvite, StoredUser } from "./types";

type InviteCodeRecord = {
  email: string;
  salt: string;
  hash: string;
  createdAt: string;
};

const path = (token: string) => `tmax/invite-codes/${token}.json`;
const SECRET = process.env.AUTH_SECRET || "schifta-dev-otp-secret";

/** Eingaben je Code (richtige zählen mit: Code, dann Code + Name sind zwei). */
const MAX_TRIES_PER_CODE = 6;
/** Eingaben je Adresse und Tag, über alle Einladungen und Firmen. */
const MAX_TRIES_PER_MAIL_DAY = 12;
const CODE_WINDOW_MS = 15 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function hashOf(token: string, salt: string, code: string): string {
  return `i1:${createHmac("sha256", SECRET).update(`invite:${token}:${salt}:${code}`).digest("hex")}`;
}

/**
 * Neuen Code für eine Einladung ausstellen. Gibt den Code im Klartext zurück, einzig für die Mail an die
 * eingeladene Adresse. Offene Team-Links ohne Adresse bekommen keinen (null), ebenso bei einem Speicherfehler:
 * dann läuft die Einladung wie bisher über den Code per Mail.
 */
export async function issueInviteCode(invite: CompanyInvite): Promise<string | null> {
  if (!invite.invitedEmail) return null;
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const salt = randomBytes(12).toString("base64url");
  const record: InviteCodeRecord = {
    email: invite.invitedEmail.toLowerCase(),
    salt,
    hash: hashOf(invite.token, salt, code),
    createdAt: new Date().toISOString(),
  };
  try {
    await putJson(path(invite.token), record);
    return code;
  } catch {
    return null;
  }
}

/** Liegt zu dieser Einladung ein Code vor? (Die Einladungs-Seite zeigt dann das Code-Feld.) */
export async function inviteHasCode(invite: CompanyInvite): Promise<boolean> {
  if (!invite.invitedEmail) return false;
  const record = await getJson<InviteCodeRecord>(path(invite.token)).catch(() => null);
  return Boolean(record && record.email === invite.invitedEmail.toLowerCase());
}

export type InviteCodeCheck = { ok: true } | { ok: false; reason: "none" | "locked" | "wrong" };

/** Eingabe prüfen. Zählt jede Eingabe, bevor verglichen wird. */
export async function checkInviteCode(invite: CompanyInvite, code: string): Promise<InviteCodeCheck> {
  const mail = (invite.invitedEmail || "").toLowerCase();
  if (!mail) return { ok: false, reason: "none" };
  const record = await getJson<InviteCodeRecord>(path(invite.token)).catch(() => null);
  if (!record || record.email !== mail) return { ok: false, reason: "none" };
  const codeKey = `invite-code:${invite.token}:${record.salt}`;
  const mailKey = `invite-code-mail:${mail}`;
  await Promise.all([rateLimitHit(codeKey, CODE_WINDOW_MS), rateLimitHit(mailKey, DAY_MS)]);
  const [codeOk, mailOk] = await Promise.all([
    rateLimitCheck(codeKey, MAX_TRIES_PER_CODE + 1, CODE_WINDOW_MS),
    rateLimitCheck(mailKey, MAX_TRIES_PER_MAIL_DAY + 1, DAY_MS),
  ]);
  if (!codeOk || !mailOk) return { ok: false, reason: "locked" };
  const given = Buffer.from(hashOf(invite.token, record.salt, code));
  const stored = Buffer.from(record.hash);
  if (given.length !== stored.length || !timingSafeEqual(given, stored)) return { ok: false, reason: "wrong" };
  return { ok: true };
}

/** Code einlösen: danach gilt er nicht mehr. */
export async function dropInviteCode(token: string): Promise<void> {
  await deleteJson(path(token)).catch(() => undefined);
}

/** Zu welcher offenen Einladung an diese Adresse gehört der Code? null: es gibt gar keine Einladung mit Code. */
export async function openInviteByCode(email: string, code: string): Promise<{ ok: true; token: string } | { ok: false; locked: boolean } | null> {
  let seen = false, locked = false;
  for (const p of await pendingInvitesFor(email)) {
    const invite = await inviteByToken(p.token);
    if (!invite || !(await inviteHasCode(invite))) continue;
    seen = true;
    const check = await checkInviteCode(invite, code);
    if (check.ok) return { ok: true, token: invite.token };
    if (check.reason === "locked") locked = true;
  }
  return seen ? { ok: false, locked } : null;
}

/**
 * Angemeldet und den Code aus der Einladungs-Mail in der App eingetippt (M15): beitreten mit der Rolle der Einladung. Die Adresse ist
 * durch die Anmeldung schon bewiesen, der Code sagt nur, welche Einladung gemeint ist.
 */
export async function joinByMailCode(user: StoredUser, code: string, source?: unknown): Promise<{ ok: true; company: Company } | { ok: false; locked: boolean } | null> {
  const hit = await openInviteByCode(user.email, code);
  if (!hit || !hit.ok) return hit;
  const done = await acceptInvite(user, hit.token, source);
  if (!done.ok) return { ok: false, locked: false };
  await dropInviteCode(hit.token);
  if (!done.alreadyMember) {
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: done.company.ownerEmail,
      action: "company.join-link",
      summary: `${user.name} ist „${done.company.name}" mit dem Code aus der Einladungs-Mail beigetreten (${done.memberRole === "client" ? "Client" : done.memberRole === "admin" ? "Admin" : "Mitarbeiter"}).`,
    }).catch(() => undefined);
  }
  return { ok: true, company: done.company };
}
