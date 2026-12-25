/**
 * Öffentliche Basis-Adresse der App für Links in Mails und Einladungen.
 * Ist NEXT_PUBLIC_APP_URL nicht gesetzt, gilt die Live-Adresse — ein
 * relativer Link („/einladung/…") funktioniert in einer Mail nie
 * (Stefan, 14.12.2026: „Einladung annehmen geht nicht").
 */
/** Mit www: stundello.de leitet dorthin weiter, und eine Weiterleitung verliert Sitzung und POST-Daten. */
export const LIVE_APP_URL = "https://www.stundello.de";

/**
 * Eine vercel.app-Adresse (z. B. cleum.vercel.app) darf nie nach außen: sie gilt wie „nicht gesetzt",
 * dann zählt stundello.de (Stefan, 25.12.2026: „es ist nur stundello.de").
 */
export function appBaseUrl(): string {
  const env = (process.env.NEXT_PUBLIC_APP_URL || "").trim();
  const ok = env && !/\.vercel\.app\b/i.test(env);
  return (ok ? env : LIVE_APP_URL).replace(/\/+$/, "");
}
