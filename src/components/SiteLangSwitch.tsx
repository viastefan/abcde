"use client";

import { LANGS, LANG_NAMES } from "@/lib/i18n/core";
import { setLang, useT } from "@/lib/i18n/client";

/**
 * Sprachwahl der Website (13.12.2026): vier ruhige Wörter, die aktuelle
 * Sprache in voller Tinte, die anderen leise. Keine Rahmen, keine Linien.
 * Ein Tipp setzt Cookie und lädt die Seite in der neuen Sprache.
 */
export default function SiteLangSwitch({ className = "" }: { className?: string }) {
  const { t, lang } = useT();
  return (
    <nav aria-label={t("lang.label")} className={`flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] ${className}`}>
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-current={l === lang ? "true" : undefined}
          onClick={() => l !== lang && setLang(l)}
          className={`font-semibold transition ${l === lang ? "text-ink" : "text-soft hover:text-ink"}`}
        >
          {LANG_NAMES[l]}
        </button>
      ))}
    </nav>
  );
}
