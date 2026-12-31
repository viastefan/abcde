"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";

const CodeFenster = dynamic(() => import("@/components/neu/CodeFenster"), { ssr: false });

/** Kein aria-expanded an der Taste: der Kopf hält das sonst für das offene Menü (kopf.module.css, site-head.css), wird oben blau und verliert sein Glas.
 * Schlüssel im Kopf der Website: öffnet am Handy und am Rechner dasselbe Fenster für den Einladungs-Code (CodeFenster.tsx, Stefan, 31.12.2026). */
export default function SiteCodeJoin({ className = "" }: { className?: string }) {
  const { t } = useT();
  const [offen, setOffen] = useState(false);
  return (
    <>
      <span className={`scj ${className}`}>
        <button type="button" className="scj-btn" onClick={() => setOffen(true)} aria-haspopup="dialog" aria-label={t("site.code.open")}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3M15 8l2 2" /></svg>
          {t("site.code.btn")}
        </button>
      </span>
      {offen && <CodeFenster zu={() => setOffen(false)} />}
    </>
  );
}
