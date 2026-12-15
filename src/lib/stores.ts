/**
 * Store-Adressen der App. Echte Links über Umgebungsvariablen setzen
 * (NEXT_PUBLIC_APPSTORE_URL / NEXT_PUBLIC_PLAY_URL); bis dahin führt der
 * Knopf auf die Download-Seite.
 */
export const APPSTORE_URL = process.env.NEXT_PUBLIC_APPSTORE_URL || "/download";
export const PLAY_URL = process.env.NEXT_PUBLIC_PLAY_URL || "/download";
