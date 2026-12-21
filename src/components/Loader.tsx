"use client";

import { useT } from "@/lib/i18n/client";

/**
 * Die eine Ladeanzeige (Stefan, 21.12.2026: „mal steht lädt, mal ein Logo, mal zwei Logos"):
 * immer ein ruhiger Kreis, daneben ein Wort, durch das ein Licht läuft. Erscheint erst nach
 * einem Augenblick, damit schnelle Seiten gar nichts zeigen. Das Logo steht nur beim Start.
 */
export default function Loader({ text, size = 22, inline = false, className = "" }: { text?: string; size?: number; inline?: boolean; className?: string }) {
  const { t } = useT();
  const word = (text || t("common.loading")).replace(/\s*(…|\.\.\.)\s*$/, "");
  return (
    <div className={`ld ${inline ? "is-inline" : ""} ${className}`} role="status" aria-live="polite">
      <svg className="ld-ring" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2.6" opacity=".14" />
        <path d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
      {inline ? <span className="sr-only">{word}</span> : <span className="ld-word">{word}<i aria-hidden><b /><b /><b /></i></span>}
    </div>
  );
}
