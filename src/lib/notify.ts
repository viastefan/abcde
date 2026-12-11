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
import { randomUUID } from "crypto";
import { BRAND } from "./brand";
import { mailLayout, sendMail } from "./mail";
import { listJson, putJson } from "./store";
import type { AppNotification, NotificationKind } from "./types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());
export const notificationPath = (email: string, id: string) =>
  `tmax/notifications/${enc(email)}/${id}.json`;
export const notificationPrefix = (email: string) => `tmax/notifications/${enc(email)}/`;

export async function listNotifications(email: string, limit = 100): Promise<AppNotification[]> {
  const all = await listJson<AppNotification>(notificationPrefix(email));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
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
  /** true = zusätzlich per Mail versuchen (nur mit Schlüssel wirksam). */
  mail?: boolean;
}): Promise<AppNotification> {
  const note: AppNotification = {
    id: randomUUID(),
    userEmail: opts.userEmail.toLowerCase(),
    companyId: opts.companyId,
    kind: opts.kind,
    title: opts.title.slice(0, 120),
    body: opts.body.slice(0, 400),
    createdAt: new Date().toISOString(),
  };
  await putJson(notificationPath(note.userEmail, note.id), note);
  // Web-Push zusätzlich (Einstellungen des Nutzers entscheiden:
  // Master-Schalter, Typ-Schalter, Ruhezeiten — lib/push.ts).
  // Fire-and-forget; ohne VAPID-Schlüssel passiert ehrlich nichts.
  void import("./push")
    .then((m) =>
      m.pushToUser({ userEmail: note.userEmail, kind: note.kind, title: note.title, body: note.body }),
    )
    .catch(() => undefined);
  if (opts.mail) {
    // Fire-and-forget: Ohne Schlüssel loggt sendMail nur und gibt false
    // zurück — die In-App-Benachrichtigung bleibt davon unberührt.
    void sendMail({
      to: note.userEmail,
      subject: `${BRAND.name}: ${note.title}`,
      html: mailLayout({ headline: note.title, lead: note.body }),
    }).catch(() => undefined);
  }
  return note;
}
