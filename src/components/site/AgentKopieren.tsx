"use client";

import { useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * „Agent verbinden“ (Stefan, 22.12.2026): ein Klick kopiert die Anleitung samt Adresse des MCP-Servers.
 * Die fügt man bei der eigenen KI ein und meldet sich dort an. Derselbe Text wie zuvor im Schlussband.
 */
export default function AgentKopieren({ className = "", vorn }: { className?: string; /** Zeichen vor dem Text (neue Startseite) */ vorn?: ReactNode }) {
  const { t } = useT();
  const [ok, setOk] = useState(false);
  const kopieren = async () => {
    const text = t("site.finale.agentp", { u: `${window.location.origin}/api/mcp` });
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch { /* ohne Zwischenablage bleibt es beim Hinweis */ }
      ta.remove();
    }
    setOk(true);
    window.setTimeout(() => setOk(false), 1800);
  };
  return (
    <button type="button" className={`agk ${className}`} onClick={kopieren} aria-live="polite">
      {vorn}
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {ok ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" /></>}
      </svg>
      {ok ? t("site.finale.copied") : t("site.agk.t")}
    </button>
  );
}
