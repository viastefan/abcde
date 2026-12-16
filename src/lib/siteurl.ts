/**
 * Adresse der öffentlichen Website für Suchmaschinen: Sitemap, Canonical, Teilen-Bilder.
 * Seit 16.12.2026 schifta.de. Bewusst getrennt von NEXT_PUBLIC_APP_URL (Anmeldung, Mails, KI-Konnektor),
 * denn die zeigt noch auf die Vercel-Adresse, und zwei Adressen für dieselbe Seite schaden bei Google.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://schifta.de").replace(/\/+$/, "");
