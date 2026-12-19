import type { Dict, Lang } from "./core";
import { APP_DE } from "./app-de";
import { APP_EN } from "./app-en";
import { APP_PL } from "./app-pl";
import { APP_RU } from "./app-ru";

/** Texte der App. Schlüssel: „<bereich>.<name>“. Deutsch ist die Vorlage. Je Sprache eine eigene Datei (app-de.ts …), damit der Browser nur die gewählte lädt. */
export const APP_DICT: Record<Lang, Dict> = { de: APP_DE, en: APP_EN, pl: APP_PL, ru: APP_RU };
