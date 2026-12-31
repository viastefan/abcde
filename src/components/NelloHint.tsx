"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import Iris from "./Iris";

/** Wie CREATE_MENU_EVENT; hier als Wort, damit eine leere Seite nicht das ganze Plus-Menü mitlädt. */
const OPEN = "schifta:create-menu";

/**
 * Eine schmale Kapsel in einer Zeile: Nello, „Sag" und ein Beispiel, das ab und zu wechselt (Stefan, 31.12.2026, 16:43: „überall bei diesen leeren
 * Seiten besser einbauen, cleaner"). Ein Tipp öffnet Nello mit dem Satz im Feld, geschickt wird erst dort. Vorbild: AvenGate.swift.
 */
export default function NelloHint({ say }: { say: string[] }) {
  const { t } = useT();
  const [at, setAt] = useState(0);
  const [on, setOn] = useState(false);
  // Auftraggeber und die eingebettete Vorschau haben kein Nello (AppShell setzt die Klasse).
  useEffect(() => { const id = window.setTimeout(() => setOn(document.documentElement.classList.contains("kann-nello")), 0); return () => window.clearTimeout(id); }, []);
  useEffect(() => {
    if (say.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => { if (!document.hidden) setAt((n) => n + 1); }, 4000);
    return () => window.clearInterval(id);
  }, [say.length]);
  if (!on || !say.length) return null;
  const line = say[at % say.length];
  return (
    <button type="button" className="nh press" onClick={() => window.dispatchEvent(new CustomEvent(OPEN, { detail: `say:${line}` }))}>
      <Iris size={28} />
      <b>{t(line.endsWith("?") ? "nello.askWord" : "nello.sayWord")}</b>
      <span key={line}>{line}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" stroke="none" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>
    </button>
  );
}
