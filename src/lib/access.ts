import type { StoredUser } from "./types";

/**
 * Alt-Zugänge aus der Passwort-Zeit: Vor dem Code-Login gab es
 * vorläufige Passwörter + Passwort-Zwang (mustSetPassword). Diese
 * Felder sind heute wirkungslos — der Login ist passwortlos — und
 * werden überall bereinigt, wo sie noch in Datensätzen stehen.
 * Diese Datei hält nur noch den Bereinigungs-Helfer dafür.
 */
export function clearLegacyAccessFields(user: StoredUser): StoredUser {
  return {
    ...user,
    mustSetPassword: false,
    tempPasswordHash: undefined,
    tempPasswordExpiresAt: undefined,
  };
}

/** Trägt der Datensatz noch Alt-Zugangs-Felder? */
export function hasLegacyAccessFields(user: StoredUser): boolean {
  return Boolean(user.mustSetPassword || user.tempPasswordHash);
}
