"use client";

import { useEffect, useState } from "react";
import { LANG_COOKIE, LANG_EVENT, LANG_LOCALE, isLang, pickLang, translate, type Dict, type Lang } from "./core";
import { APP_DICT } from "./app";
import { SITE_DICT } from "./site";

const ALL: Record<Lang, Dict> = {
  de: { ...SITE_DICT.de, ...APP_DICT.de },
  en: { ...SITE_DICT.en, ...APP_DICT.en },
  pl: { ...SITE_DICT.pl, ...APP_DICT.pl },
  ru: { ...SITE_DICT.ru, ...APP_DICT.ru },
};

export function readLang(): Lang {
  if (typeof document === "undefined") return "de";
  const m = document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE}=([a-z]{2})`));
  if (m && isLang(m[1])) return m[1];
  try {
    const v = localStorage.getItem(LANG_COOKIE);
    if (isLang(v)) return v;
  } catch { /* egal */ }
  return pickLang(navigator.language);
}

/** Sprache setzen: Cookie (ein Jahr), localStorage, <html lang>, Event. */
export function setLang(lang: Lang, reload = true) {
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
  try { localStorage.setItem(LANG_COOKIE, lang); } catch { /* egal */ }
  document.documentElement.lang = lang;
  window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: lang }));
  // Server-Seiten (Website) lesen das Cookie: einmal neu laden.
  if (reload) window.location.reload();
}

/** Hook: aktuelle Sprache + t(). Bis zum Mount Deutsch (gleich wie der Server). */
export function useT() {
  const [lang, setL] = useState<Lang>("de");
  useEffect(() => {
    setL(readLang());
    const on = (e: Event) => {
      const d = (e as CustomEvent<Lang>).detail;
      if (isLang(d)) setL(d);
    };
    window.addEventListener(LANG_EVENT, on);
    return () => window.removeEventListener(LANG_EVENT, on);
  }, []);
  const t = (key: string, vars?: Record<string, string | number>) => translate(ALL, lang, key, vars);
  return { t, lang, locale: LANG_LOCALE[lang] };
}
