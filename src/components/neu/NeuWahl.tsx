"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LANGS, LANG_NAMES } from "@/lib/i18n/core";
import { setLang, useT } from "@/lib/i18n/client";
import { getSiteTheme, setSiteTheme, THEME_EVENT, type SiteTheme } from "@/lib/theme";
import s from "./fuss.module.css";

/** Sprache und Ansicht im Fuß: nur ein graues Linienzeichen, darunter liegt die Auswahl des Geräts selbst (am iPhone das Rad, am Rechner das Menü). Stefan, 30.12.2026. */
const Z = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>;
const ANSICHT: { id: SiteTheme; k: string; z: ReactNode }[] = [
  { id: "hell", k: "settings.themeLight", z: <><circle cx="12" cy="12" r="4" /><path d="M12 3v1.6M12 19.4V21M3 12h1.6M19.4 12H21M5.6 5.6l1.2 1.2M17.2 17.2l1.2 1.2M5.6 18.4l1.2-1.2M17.2 6.8l1.2-1.2" /></> },
  { id: "dunkel", k: "settings.themeDark", z: <path d="M20 14.2A8 8 0 0 1 9.8 4a8 8 0 1 0 10.2 10.2z" /> },
  { id: "company", k: "site.theme.company", z: <path d="M12 3.5c3.4 4 5.6 6.9 5.6 10a5.6 5.6 0 0 1-11.2 0c0-3.1 2.2-6 5.6-10z" /> },
];

export default function NeuWahl() {
  const { t, lang } = useT();
  const [ansicht, setAnsicht] = useState<SiteTheme>("hell");
  useEffect(() => {
    const gleich = () => setAnsicht(getSiteTheme());
    gleich();
    window.addEventListener(THEME_EVENT, gleich);
    return () => window.removeEventListener(THEME_EVENT, gleich);
  }, []);
  return (
    <>
      <label className={s.wahl}>
        <Z><circle cx="12" cy="12" r="8.6" /><path d="M3.4 12h17.2M12 3.4c2.4 2.5 3.6 5.3 3.6 8.6s-1.2 6.1-3.6 8.6c-2.4-2.5-3.6-5.3-3.6-8.6s1.2-6.1 3.6-8.6z" /></Z>
        <select aria-label={t("site.neu.sprache")} value={lang} onChange={(e) => setLang(e.target.value as typeof lang)}>{LANGS.map((l) => <option key={l} value={l} lang={l}>{LANG_NAMES[l]}</option>)}</select>
      </label>
      <label className={s.wahl}>
        <Z>{(ANSICHT.find((x) => x.id === ansicht) ?? ANSICHT[0]).z}</Z>
        <select aria-label={t("site.neu.ansicht")} value={ansicht} onChange={(e) => setSiteTheme(e.target.value as SiteTheme)}>{ANSICHT.map((x) => <option key={x.id} value={x.id}>{t(x.k)}</option>)}</select>
      </label>
    </>
  );
}
