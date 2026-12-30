/**
 * Adresse der öffentlichen Website für Suchmaschinen: Sitemap, Canonical, Teilen-Bilder.
 * Seit 28.12.2026 antwortet stundello.com selbst, stundello.de leitet dorthin weiter. Hier muss die Adresse stehen, die selbst
 * antwortet, sonst zeigt Google auf eine Weiterleitung. Bewusst getrennt von NEXT_PUBLIC_APP_URL (Anmeldung, Mails, KI-Konnektor).
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://stundello.com").replace(/\/+$/, "");
