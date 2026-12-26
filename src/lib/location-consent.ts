/**
 * Standort-Freigabe (Admin-Genehmigung): Live-Standort läuft in einer
 * Firma NUR, wenn zwei Dinge zusammenkommen —
 *   1. der Admin hat die Standort-Nutzung für die Person FREIGEGEBEN
 *      (dieser Datensatz), und
 *   2. die Person hat ihr eigenes Opt-in eingeschaltet
 *      (StoredUser.liveLocationOptIn).
 * Ablauf: Aktivierung wird angefragt (vom Mitarbeiter selbst oder vom
 * Admin für ein Mitglied) → der Admin bekommt eine Benachrichtigung
 * (App-Center + Push) → er genehmigt oder lehnt ab → die Person wird
 * über die Entscheidung benachrichtigt. Widerruf jederzeit durch den
 * Admin; ohne Freigabe nimmt /api/shifts/livepos keine Position an.
 * Solo-Konten (keine Firma) sind ihr eigener Admin — dort gilt nur
 * das eigene Opt-in.
 */
import { getJson, listJson, putJson } from "./store";

export type LocationConsentStatus = "none" | "pending" | "approved" | "declined";

export type LocationConsent = {
  companyId: string;
  email: string;
  status: LocationConsentStatus;
  /** Wer die Aktivierung angefragt hat (E-Mail) + aus welcher Rolle. */
  requestedBy?: string;
  requestedByRole?: "admin" | "worker";
  requestedAt?: string;
  decidedBy?: string;
  decidedAt?: string;
  updatedAt: string;
};

const enc = (email: string) => encodeURIComponent(email.toLowerCase());
export const consentPath = (companyId: string, email: string) =>
  `tmax/location-consent/${companyId}/${enc(email)}.json`;
export const consentPrefix = (companyId: string) => `tmax/location-consent/${companyId}/`;

export async function getConsent(companyId: string, email: string): Promise<LocationConsent> {
  const found = await getJson<LocationConsent>(consentPath(companyId, email));
  if (found) return found;
  return { companyId, email: email.toLowerCase(), status: "none", updatedAt: new Date(0).toISOString() };
}

export async function listConsents(companyId: string): Promise<LocationConsent[]> {
  return listJson<LocationConsent>(consentPrefix(companyId));
}

export async function saveConsent(consent: LocationConsent): Promise<LocationConsent> {
  const next = { ...consent, email: consent.email.toLowerCase(), updatedAt: new Date().toISOString() };
  await putJson(consentPath(next.companyId, next.email), next);
  return next;
}

/** Darf für diese Person in dieser Firma Live-Standort laufen? */
/**
 * Darf der Live-Standort dieser Person geteilt werden? Wer selbst die Leitung ist, gibt sich nicht noch einmal frei (Stefan, 27.12.2026, 00:08:
 * „Was soll das ‚Wartet auf Freigabe' hier?"). Die eigene Zustimmung bei jedem Schichtstart bleibt für alle nötig.
 */
export async function liveAllowed(companyId: string | null, person: { email: string; role?: string }): Promise<boolean> {
  return person.role === "lead" || locationApproved(companyId, person.email);
}

export async function locationApproved(companyId: string | null, email: string): Promise<boolean> {
  if (!companyId) return true; // Solo = eigener Admin, nur Opt-in zählt.
  const consent = await getConsent(companyId, email);
  return consent.status === "approved";
}
