import { KONTAKT_MAIL } from "./kontakt";

/**
 * Das Stundello-Team (28.12.2026): wer Anfragen, Support und die Wunschliste sehen darf und den Push dazu bekommt.
 * Immer dabei ist die Kontaktadresse selbst; ein Konto darauf gibt es nur mit dem Code aus diesem Postfach.
 * Weitere Adressen: SCHIFTA_LEADS_TO (Komma-Liste). Mails ans Team gehen immer an KONTAKT_MAIL.
 */
export const teamEmails = (): string[] => [
  ...new Set([KONTAKT_MAIL, ...(process.env.SCHIFTA_LEADS_TO || "").split(",")].map((m) => m.trim().toLowerCase()).filter(Boolean)),
];

export const istTeam = (email?: string | null) => Boolean(email) && teamEmails().includes(email!.toLowerCase());
