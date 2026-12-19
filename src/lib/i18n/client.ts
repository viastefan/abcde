"use client";

import { useEffect, useState } from "react";
import { LANG_COOKIE, LANG_EVENT, LANG_LOCALE, isLang, pickLang, translate, type Dict, type Lang } from "./core";
import { SITE_DE } from "./site-de";
import { APP_DE } from "./app-de";

/**
 * Wörterbücher im Browser (19.12.2026, Ladezeit): Deutsch liegt im Hauptpaket, Englisch, Polnisch und Russisch
 * werden erst nachgeladen, wenn jemand sie wirklich nutzt. Vorher steckten alle vier Sprachen (rund 180 KB
 * komprimiert) in jedem Seitenaufruf. Bis die Sprache da ist, gilt Deutsch (translate fällt darauf zurück).
 */
const ALL: Record<Lang, Dict> = { de: { ...SITE_DE, ...APP_DE }, en: {}, pl: {}, ru: {} };
const LADER: Record<Exclude<Lang, "de">, () => Promise<Dict>> = {
  en: async () => { const [s, a] = await Promise.all([import("./site-en"), import("./app-en")]); return { ...s.SITE_EN, ...a.APP_EN }; },
  pl: async () => { const [s, a] = await Promise.all([import("./site-pl"), import("./app-pl")]); return { ...s.SITE_PL, ...a.APP_PL }; },
  ru: async () => { const [s, a] = await Promise.all([import("./site-ru"), import("./app-ru")]); return { ...s.SITE_RU, ...a.APP_RU }; },
};
const geladen = new Set<Lang>(["de"]);
const laufend = new Map<Lang, Promise<void>>();
function sprachePruefen(lang: Lang): Promise<void> {
  if (geladen.has(lang) || lang === "de") return Promise.resolve();
  let p = laufend.get(lang);
  if (!p) {
    p = LADER[lang]().then((d) => { ALL[lang] = d; geladen.add(lang); }).catch(() => { laufend.delete(lang); });
    laufend.set(lang, p);
  }
  return p;
}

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
  const [, neu] = useState(0);
  useEffect(() => {
    if (geladen.has(lang)) return;
    let aktiv = true;
    void sprachePruefen(lang).then(() => { if (aktiv && geladen.has(lang)) neu((n) => n + 1); });
    return () => { aktiv = false; };
  }, [lang]);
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
