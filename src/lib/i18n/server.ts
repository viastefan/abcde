import { cookies, headers } from "next/headers";
import { LANG_COOKIE, LANG_LOCALE, isLang, pickLang, translate, type Lang } from "./core";
import { SITE_DICT } from "./site";
import { APP_DICT } from "./app";

/** Sprache auf dem Server: Cookie, sonst Accept-Language, sonst Deutsch. */
export async function getServerLang(): Promise<Lang> {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(c)) return c;
  return pickLang((await headers()).get("accept-language"));
}

/** Zusammengeführte Wörterbücher: einmal je Server-Instanz gebaut, nicht bei jedem Aufruf (das waren je Seite mehrere tausend Einträge mal vier Sprachen). */
const ALL = {
  de: { ...SITE_DICT.de, ...APP_DICT.de },
  en: { ...SITE_DICT.en, ...APP_DICT.en },
  pl: { ...SITE_DICT.pl, ...APP_DICT.pl },
  ru: { ...SITE_DICT.ru, ...APP_DICT.ru },
};

/** t() für Server-Komponenten. */
export async function getServerT() {
  const lang = await getServerLang();
  return { lang, locale: LANG_LOCALE[lang], t: (key: string, vars?: Record<string, string | number>) => translate(ALL, lang, key, vars) };
}
