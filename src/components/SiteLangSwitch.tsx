"use client";

import { useEffect, useRef, useState } from "react";
import { LANGS, LANG_NAMES } from "@/lib/i18n/core";
import { setLang, useT } from "@/lib/i18n/client";

/**
 * Sprachwahl der Website: ein kleiner Knopf mit Weltkugel und aktueller Sprache,
 * ein Klick öffnet ein kleines Fenster mit den vier Sprachen (Haken bei der aktiven).
 * Keine Rahmen, keine Linien, kein Fokusrahmen.
 */
export default function SiteLangSwitch({ className = "" }: { className?: string }) {
  const { t, lang } = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", esc); };
  }, [open]);

  return (
    <div ref={box} className={`lgs ${className}`}>
      <button type="button" className="lgs-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={t("lang.label")} onClick={() => setOpen((o) => !o)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z" /></svg>
        <span>{LANG_NAMES[lang]}</span>
        <svg className="lgs-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 15l6-6 6 6" /></svg>
      </button>
      {open && (
        <ul className="lgs-pop" role="listbox" aria-label={t("lang.label")}>
          {LANGS.map((l) => (
            <li key={l} role="option" aria-selected={l === lang}>
              <button type="button" lang={l} className={l === lang ? "is-on" : ""} onClick={() => { setOpen(false); if (l !== lang) setLang(l); }}>
                <span>{LANG_NAMES[l]}</span>
                {l === lang && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
