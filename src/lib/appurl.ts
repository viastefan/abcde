/**
 * Öffentliche Basis-Adresse der App für Links in Mails und Einladungen.
 * Ist NEXT_PUBLIC_APP_URL nicht gesetzt, gilt die Live-Adresse — ein
 * relativer Link („/einladung/…") funktioniert in einer Mail nie
 * (Stefan, 14.12.2026: „Einladung annehmen geht nicht").
 */
/**
 * Seit 28.12.2026 antwortet stundello.com selbst, www.stundello.de leitet dorthin weiter. Eine Weiterleitung verliert Sitzung und
 * POST-Daten (Anmeldung, KI-Konnektor), darum hier immer die Adresse, die selbst antwortet.
 */
export const LIVE_APP_URL = "https://stundello.com";

/**
 * Eine vercel.app-Adresse (z. B. cleum.vercel.app) darf nie nach außen: sie gilt wie „nicht gesetzt",
 * dann zählt stundello.de (Stefan, 25.12.2026: „es ist nur stundello.de").
 */
/** Frühere und weiterleitende Adressen: wer sie benutzt, verliert unterwegs den Zugang (Konnektor) und POST-Daten. */
const MOVED = /^https?:\/\/(www\.stundello\.com|(www\.)?stundello\.de|(www\.)?schifta\.[a-z]+|(www\.)?fendara\.[a-z]+)\b/i;

export function appBaseUrl(): string {
  const env = (process.env.NEXT_PUBLIC_APP_URL || "").trim();
  const ok = env && !/\.vercel\.app\b/i.test(env) && !MOVED.test(env);
  return (ok ? env : LIVE_APP_URL).replace(/\/+$/, "");
}
