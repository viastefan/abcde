/**
 * Sprache (Bündel 10): Die App spricht heute Deutsch — fest. Diese
 * Datei ist die vorbereitete Struktur für weitere Sprachen: Alle
 * neuen Flächen ziehen ihre festen Begriffe über t(), weitere
 * Sprachen kommen als eigenes Wörterbuch dazu (locales["en"] usw.),
 * ohne die Komponenten anzufassen. Die Auswahl steht in den
 * Einstellungen (Bereich „Sprache").
 */
export type Locale = "de";

export const LOCALES: { id: Locale; label: string }[] = [{ id: "de", label: "Deutsch" }];

const de = {
  "nav.home": "Start",
  "nav.hinweise": "Hinweise",
  "nav.kalender": "Kalender",
  "nav.stundenzettel": "Stundenzettel",
  "nav.chat": "Chat",
  "nav.admin": "Admin",
  "nav.geraete": "Geräte",
  "nav.dokumente": "Dokumente",
  "nav.einstellungen": "Einstellungen",
  "hinweise.leer": "Keine Hinweise.",
  "hinweise.leerText": "Freigaben und Plan-Änderungen landen hier.",
  "chat.leerText": "Nachrichten ans Team stehen hier.",
} as const;

export type I18nKey = keyof typeof de;

const dictionaries: Record<Locale, Record<I18nKey, string>> = { de };

/** Aktive Sprache — heute fest Deutsch, Struktur für mehr steht. */
export const ACTIVE_LOCALE: Locale = "de";

export function t(key: I18nKey, locale: Locale = ACTIVE_LOCALE): string {
  return dictionaries[locale][key];
}
