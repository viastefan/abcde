/**
 * Öffentliche Basis-Adresse der App für Links in Mails und Einladungen.
 * Ist NEXT_PUBLIC_APP_URL nicht gesetzt, gilt die Live-Adresse — ein
 * relativer Link („/einladung/…") funktioniert in einer Mail nie
 * (Stefan, 14.12.2026: „Einladung annehmen geht nicht").
 */
/** Mit www: stundello.de leitet dorthin weiter, und eine Weiterleitung verliert Sitzung und POST-Daten. */
export const LIVE_APP_URL = "https://www.stundello.de";

export function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || LIVE_APP_URL).replace(/\/+$/, "");
}
