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

export async function announceJoin(company: Company, user: StoredUser): Promise<void> {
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
        ref: { type: "join", id: user.id, email: mail, company: company.name },
      }),
    ),
    notifyUser({
      userEmail: mail,
      companyId: company.id,
      kind: "invite",
      title: `Willkommen bei ${company.name}`,
      body: role === "client" ? "Du siehst hier deine Objekte, Kontrollen und Berichte." : "Deine Schichten, Aufgaben und das Team stehen schon für dich bereit.",
      ref: { type: "join", id: user.id, email: mail, mine: true, company: company.name },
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
