/**
 * Wer dazukommt, wird gesehen (Stefan, 15.12.2026): Sobald eine Einladung
 * angenommen ist, erfahren es beide Seiten. Die Leitung sieht „Kerstin ist
 * jetzt im Team", die Person „Willkommen bei …". In der App erscheint das als
 * Glas-Bild (JoinOverlay), dazu steht es auf „Heute" und in den Nachrichten.
 */
import { companyMembers } from "./company";
import { notifyUser } from "./notify";
import type { Company, StoredUser } from "./types";

const first = (u: StoredUser) => (u.name || u.email).split(" ")[0];
const AS: Record<string, string> = { admin: "als Admin", client: "als Auftraggeber", worker: "im Team" };

/** `from`: aus der Einladung, wenn es eine gab: Objekt, zu dem eingeladen wurde, und wer eingeladen hat. */
export async function announceJoin(company: Company, user: StoredUser, from: { site?: string; byName?: string; byEmail?: string } = {}): Promise<void> {
  // „Willkommen bei Hid" las sich, als hieße die App so (Stefan, 30.12.2026, 03:08). Jetzt steht da, was passiert ist: du bist im Team
  // dieser Firma, in Stundello, eingeladen von wem und für welches Objekt.
  const site = (from.site || "").trim();
  const by = (from.byName || "").trim().split(" ")[0];
  const where = site ? ` Du bist für „${site}“ eingeteilt.` : "";
  const who = by ? `${by} hat dich eingeladen. ` : "";
  const mail = user.email.toLowerCase();
  const role = user.memberRole || "worker";
  const members = await companyMembers(company.id).catch(() => []);
  const leads = new Set([company.ownerEmail.toLowerCase(), ...members.filter((m) => m.memberRole === "admin").map((m) => m.email.toLowerCase())]);
  leads.delete(mail);
  await Promise.all([
    ...[...leads].map((to) =>
      notifyUser({
        userEmail: to,
        companyId: company.id,
        kind: "invite",
        title: `${first(user)} ist jetzt dabei`,
        body: `${user.name || user.email} hat die Einladung angenommen und ist ${AS[role]} bei ${company.name}.`,
        ref: { type: "join", id: user.id, email: mail, company: company.name, name: user.name || user.email, ...(site ? { site } : {}) },
      }),
    ),
    notifyUser({
      userEmail: mail,
      companyId: company.id,
      kind: "invite",
      title: `Du bist jetzt im Team von ${company.name}`,
      body: role === "client"
        ? `${who}${company.name} arbeitet mit Stundello. Hier siehst du deine Objekte, Kontrollen und Berichte.${site ? ` Dein Objekt: „${site}“.` : ""}`
        : `${who}${company.name} plant Schichten, Aufgaben und Zeiten mit Stundello.${where} Unter „Heute“ steht, was als Nächstes ansteht.`,
      ref: { type: "join", id: user.id, email: mail, mine: true, company: company.name, ...(site ? { site } : {}), ...(from.byName ? { byName: from.byName } : {}), by: (from.byEmail || company.ownerEmail).toLowerCase() },
    }),
  ]).catch(() => undefined);
}

/** Erste Nachricht nach der Registrierung, damit niemand vor einer leeren App sitzt. */
export async function announceWelcome(user: StoredUser): Promise<void> {
  await notifyUser({
    userEmail: user.email,
    kind: "invite",
    title: `Schön, dass du da bist, ${first(user)}`,
    body: "Du bist angemeldet. So geht es los: Lege deine Firma und das erste Objekt an, hol dein Team dazu und teile die erste Schicht ein. Bei Fragen hilft dir Nello über das Plus oben.",
    ref: { type: "welcome", id: user.id, email: user.email.toLowerCase() },
  }).catch(() => undefined);
}
