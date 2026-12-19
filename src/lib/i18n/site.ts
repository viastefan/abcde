import type { Dict, Lang } from "./core";
import { SITE_DE } from "./site-de";
import { SITE_EN } from "./site-en";
import { SITE_PL } from "./site-pl";
import { SITE_RU } from "./site-ru";

/**
 * Texte der Website. Schlüssel: „site.<bereich>.<name>“.
 * Deutsch ist die Quelle (unverändert der bisherige Seitentext); fehlt in
 * einer Sprache ein Schlüssel, gilt Deutsch. Rechtstexte (Impressum,
 * Datenschutz) bleiben deutsch und stehen nicht hier.
 */


export const SITE_DICT: Record<Lang, Dict> = { de: SITE_DE, en: SITE_EN, pl: SITE_PL, ru: SITE_RU };


export { navKey } from "./core";
