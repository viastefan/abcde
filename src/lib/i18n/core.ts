/**
 * Sprachen (13.12.2026): Deutsch, Englisch, Polnisch, Russisch für
 * Website und App. Die Wahl liegt im Cookie „schifta-lang“ (damit auch
 * Server-Seiten sie lesen) und im localStorage; ohne Wahl gilt die
 * Sprache des Geräts, sonst Deutsch.
 */
export const LANGS = ["de", "en", "pl", "ru"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_COOKIE = "schifta-lang";
export const LANG_EVENT = "schifta:lang";

export const LANG_NAMES: Record<Lang, string> = {
  de: "Deutsch",
  en: "English",
  pl: "Polski",
  ru: "Русский",
};

/** Locale für Datum/Zahl je Sprache. */
export const LANG_LOCALE: Record<Lang, string> = { de: "de-DE", en: "en-GB", pl: "pl-PL", ru: "ru-RU" };

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

/** Aus Accept-Language bzw. navigator.language die passende Sprache. */
export function pickLang(header: string | null | undefined): Lang {
  const parts = String(header || "").toLowerCase().split(",");
  for (const p of parts) {
    const code = p.trim().slice(0, 2);
    if (isLang(code)) return code;
  }
  return "de";
}

export type Dict = Record<string, string>;

/** Text nachschlagen; fehlt ein Eintrag, gilt Deutsch, sonst der Schlüssel. */
export function translate(dicts: Record<Lang, Dict>, lang: Lang, key: string, vars?: Record<string, string | number>): string {
  let s = dicts[lang]?.[key] ?? dicts.de?.[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Schlüssel eines Navigationsziels („/preise“ → „site.nav.preise“). */
export function navKey(href: string): string {
  return `site.nav.${href.replace(/^\//, "").split(/[/?#]/)[0] || "home"}`;
}
