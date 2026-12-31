"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { LANGS, LANG_NAMES } from "@/lib/i18n/core";
import { setLang, useT } from "@/lib/i18n/client";
import s from "./fuss.module.css";

/** Sprache im Fuß (die Wahl der Ansicht ist am 31.12.2026 entfallen: der neue Stil ist nur hell gebaut): nur ein graues Linienzeichen, darüber geht ein eigenes Menü aus weißem Glas auf (Stefan, 31.12.2026: die Auswahl des Geräts „sieht veraltet aus"). Pfeiltasten und Esc gehen. */
const Z = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>;

const Haken = () => <svg viewBox="0 0 12 12" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.4 6.4 4.9 8.8 9.7 3.5" /></svg>;

function Menue({ name, zeichen, wert, posten, waehlen }: { name: string; zeichen: ReactNode; wert: string; posten: { id: string; wort: string; z?: ReactNode; lang?: string }[]; waehlen: (id: string) => void }) {
  const [auf, setAuf] = useState(false);
  const huelle = useRef<HTMLDivElement>(null), taste = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!auf) return;
    // nie über den Rand des Schirms hinaus
    const m = huelle.current?.querySelector<HTMLElement>("[role=menu]");
    if (m) { const r = huelle.current!.getBoundingClientRect(), halb = m.offsetWidth / 2, x = r.left + r.width / 2; m.style.marginLeft = `${Math.max(12 + halb, Math.min(document.documentElement.clientWidth - 12 - halb, x)) - x}px`; }
    huelle.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus({ preventScroll: true });
    const weg = (e: PointerEvent) => { if (!huelle.current?.contains(e.target as Node)) setAuf(false); };
    document.addEventListener("pointerdown", weg);
    return () => document.removeEventListener("pointerdown", weg);
  }, [auf]);
  const zu = () => { setAuf(false); taste.current?.focus({ preventScroll: true }); };
  const tasten = (e: KeyboardEvent) => {
    if (!auf) return;
    if (e.key === "Escape") { e.preventDefault(); zu(); return; }
    if (e.key === "Tab") { setAuf(false); return; }
    const schritt = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!schritt) return;
    e.preventDefault();
    const alle = [...huelle.current!.querySelectorAll<HTMLElement>("[role=menuitemradio]")], i = alle.indexOf(document.activeElement as HTMLElement);
    alle[(i + schritt + alle.length) % alle.length].focus();
  };
  return (
    <div ref={huelle} className={s.wahl} onKeyDown={tasten}>
      <button ref={taste} type="button" aria-label={name} aria-haspopup="menu" aria-expanded={auf} onClick={() => setAuf(!auf)}>{zeichen}</button>
      {auf && <div className={s.menue} role="menu" aria-label={name}>{posten.map((p) => <button key={p.id} type="button" role="menuitemradio" aria-checked={p.id === wert} lang={p.lang} onClick={() => { waehlen(p.id); zu(); }}>{p.z}<span>{p.wort}</span>{p.id === wert && <Haken />}</button>)}</div>}
    </div>
  );
}

export default function NeuWahl() {
  const { t, lang } = useT();
  return (
    <div className={s.wahlen}>
      <Menue name={t("site.neu.sprache")} wert={lang} waehlen={(id) => setLang(id as typeof lang)} posten={LANGS.map((l) => ({ id: l, wort: LANG_NAMES[l], lang: l }))}
        zeichen={<Z><circle cx="12" cy="12" r="8.6" /><path d="M3.4 12h17.2M12 3.4c2.4 2.5 3.6 5.3 3.6 8.6s-1.2 6.1-3.6 8.6c-2.4-2.5-3.6-5.3-3.6-8.6s1.2-6.1 3.6-8.6z" /></Z>} />
    </div>
  );
}
