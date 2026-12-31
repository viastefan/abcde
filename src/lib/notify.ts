/**
 * Benachrichtigungs-Schicht: Ereignisse der App (Zuweisung, Abwesenheit,
 * Tausch, Bericht, Einladung, Standort-Markierung) erzeugen Einträge im
 * In-App-Center des Empfängers — erzeugt an denselben Stellen, an denen
 * die Ereignisse wirklich passieren.
 *
 * Versand-Kanäle ehrlich: Das Center in der App ist der verlässliche
 * Kanal. Eine Mail geht nur zusätzlich raus, wenn ein RESEND_API_KEY
 * gesetzt ist (sendMail meldet das ehrlich zurück). Web-Push läuft
 * zusätzlich über lib/push.ts — nur mit VAPID-Schlüsseln und nur an
 * Geräte, die der Nutzer in den Einstellungen aktiviert hat.
 */
import { after } from "next/server";
import { randomUUID } from "crypto";
import { BRAND } from "./brand";
import { mailLayout, sendMail } from "./mail";
import { listJson, putJson, updateJson } from "./store";
import type { AppNotification, NotificationBox, NotificationKind } from "./types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());
export const notificationPath = (email: string, id: string) =>
  `tmax/notifications/${enc(email)}/${id}.json`;
export const notificationPrefix = (email: string) => `tmax/notifications/${enc(email)}/`;

/** Ablage einer Nachricht: Papierkorb vor Archiv vor Eingang. */
export function boxOf(n: AppNotification): NotificationBox {
  if (n.deletedAt) return "trash";
  if (n.archivedAt) return "archive";
  return "inbox";
}

/**
 * Nachrichten eines Nutzers, neueste zuerst. Ohne `box` alle Ablagen —
 * gelöscht wird nie etwas endgültig (Stefan, 13.12.2026: „alles wird
 * gespeichert … man kann jederzeit drauf zugreifen").
 */
export async function listNotifications(
  email: string,
  opts: { box?: NotificationBox | "all"; limit?: number } | number = {},
): Promise<AppNotification[]> {
  const o = typeof opts === "number" ? { limit: opts } : opts;
  const box = o.box || "all";
  const all = await listJson<AppNotification>(notificationPrefix(email));
  return all
    .filter((n) => n && typeof n.id === "string" && typeof n.createdAt === "string")
    .filter((n) => box === "all" || boxOf(n) === box)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, o.limit ?? 500);
}

/**
 * Wer das Gespräch oder die Ansage selbst gelesen hat, bekommt den Hinweis dazu nicht noch einmal als neu gezeigt.
 * Der Hinweis bleibt im Eingang, nur ohne Punkt. `match` prüft den Verweis der Nachricht.
 */
export async function settleNotices(email: string, match: (ref: NonNullable<AppNotification["ref"]>) => boolean): Promise<number> {
  const open = (await listNotifications(email, { box: "inbox", limit: 300 })).filter((n) => !n.readAt && n.kind === "chat.message" && n.ref && match(n.ref));
  const now = new Date().toISOString();
  await Promise.all(open.map((n) => updateJson<AppNotification>(notificationPath(email, n.id), (cur) => (cur && !cur.readAt ? { ...cur, readAt: now } : undefined)).catch(() => undefined)));
  return open.length;
}

/** Zahlen je Ablage; „ungelesen" zählt nur der Eingang. */
export function countBoxes(all: AppNotification[]) {
  const c = { inbox: 0, archive: 0, trash: 0, unread: 0 };
  for (const n of all) {
    const b = boxOf(n);
    c[b] += 1;
    if (b === "inbox" && !n.readAt) c.unread += 1;
  }
  return c;
}

/**
 * Zusatz-Kanäle nach der Antwort, aber sicher zu Ende: `after` hält die Funktion
 * auf Vercel wach. Ohne Anfrage (Tests, Skripte) läuft es einfach los.
 */
function later(job: () => Promise<unknown>) {
  const safe = () => job().catch((e) => console.error("[notify]", (e as Error)?.message));
  try { after(safe); } catch { void safe(); }
}

/**
 * Benachrichtigung anlegen. Fehler beim Zusatz-Kanal (Mail) ändern nichts
 * am In-App-Eintrag — der ist die Wahrheit.
 */
export async function notifyUser(opts: {
  userEmail: string;
  companyId?: string;
  kind: NotificationKind;
  title: string;
  body: string;
  ref?: AppNotification["ref"];
  plan?: AppNotification["plan"];
  files?: AppNotification["files"];
  /** Wer es ausgelöst hat; ohne Angabe die Person, die gerade angemeldet ist. */
  from?: string;
  /** true = zusätzlich per Mail versuchen (nur mit Schlüssel wirksam). */
  mail?: boolean;
}): Promise<AppNotification> {
  const to = opts.userEmail.toLowerCase();
  // In Hintergrundläufen gibt es keine angemeldete Person: dann hat es niemand ausgelöst, und es gibt niemanden zum Antworten.
  const from = (opts.from || (await import("./session").then((m) => m.currentUser()).catch(() => null))?.email || "").toLowerCase();
  const note: AppNotification = {
    id: randomUUID(),
    userEmail: opts.userEmail.toLowerCase(),
    companyId: opts.companyId,
    kind: opts.kind,
    title: opts.title.slice(0, 120),
    body: opts.body.slice(0, 400),
    ...(opts.ref ? { ref: opts.ref } : {}),
    ...(from && from !== to ? { from } : {}),
    ...(opts.plan ? { plan: opts.plan } : {}),
    ...(opts.files?.length ? { files: opts.files.slice(0, 4) } : {}),
    createdAt: new Date().toISOString(),
  };
  await putJson(notificationPath(note.userEmail, note.id), note);
  // Web-Push zusätzlich (Einstellungen des Nutzers entscheiden:
  // Master-Schalter, Typ-Schalter, Ruhezeiten — lib/push.ts).
  // Ohne VAPID- und Apple-Schlüssel passiert ehrlich nichts.
  later(async () => (await import("./push")).pushToUser({ userEmail: note.userEmail, kind: note.kind, title: note.title, body: note.body }));
  if (opts.mail) {
    // Ohne Schlüssel loggt sendMail nur und gibt false
    // zurück — die In-App-Benachrichtigung bleibt davon unberührt.
    later(() => sendMail({
      to: note.userEmail,
      subject: `${BRAND.name}: ${note.title}`,
      html: mailLayout({ headline: note.title, lead: note.body }),
    }));
  }
  return note;
}
