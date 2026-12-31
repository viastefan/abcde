"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

/** So lange darf ein Ladekreis allein stehen, danach gibt es einen Ausweg. */
const LANG_MS = 15_000;

/**
 * Die eine Ladeanzeige (Stefan, 21.12.2026: „mal steht lädt, mal ein Logo, mal zwei Logos"):
 * immer ein ruhiger Kreis, daneben ein Wort, durch das ein Licht läuft. Erscheint erst nach
 * einem Augenblick, damit schnelle Seiten gar nichts zeigen. Das Logo steht nur beim Start.
 * Kommt nach 15 Sekunden nichts, steht hier „Noch einmal": vorher kreiste er ohne Netz für immer (31.12.2026).
 * Wartet jemand auf eine Arbeit, die lange dauern darf (Firma anlegen), hält `geduld` den Kreis.
 */
export default function Loader({ text, size = 22, inline = false, geduld = false, again, className = "" }: { text?: string; size?: number; inline?: boolean; geduld?: boolean; again?: () => void; className?: string }) {
  const { t } = useT();
  const [lang, setLang] = useState(false);
  const wacht = !inline && !geduld;
  useEffect(() => {
    if (!wacht || lang) return;
    const id = window.setTimeout(() => setLang(true), LANG_MS);
    return () => window.clearTimeout(id);
  }, [wacht, lang]);
  const word = (text || t("common.loading")).replace(/\s*(…|\.\.\.)\s*$/, "");
  if (wacht && lang) return (
    <div className={`ld is-lang ${className}`} role="status" aria-live="polite">
      <p>{t("common.slow")}</p>
      <button type="button" className="press" onClick={() => { setLang(false); if (again) again(); else window.location.reload(); }}>{t("common.retry")}</button>
    </div>
  );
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
