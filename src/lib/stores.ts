/**
 * Store-Adressen der App. Echte Links über Umgebungsvariablen setzen
 * (NEXT_PUBLIC_APPSTORE_URL / NEXT_PUBLIC_PLAY_URL). Bis dahin steht überall
 * „Bald" (Stefan, 28.12.2026), mit der Adresse schaltet alles von selbst um.
 */
export const APPSTORE_DA = Boolean(process.env.NEXT_PUBLIC_APPSTORE_URL);
export const PLAY_DA = Boolean(process.env.NEXT_PUBLIC_PLAY_URL);
export const APPSTORE_URL = process.env.NEXT_PUBLIC_APPSTORE_URL || "/download";
export const PLAY_URL = process.env.NEXT_PUBLIC_PLAY_URL || "/download";
