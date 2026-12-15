"use client";

import { useEffect, useState } from "react";
import AiControl from "./AiControl";
import Iris from "./Iris";
import { useT } from "@/lib/i18n/client";

/**
 * Aven am Desktop (Stefan, 15.12.2026): unten rechts die lebendige Iris als
 * Taste, ein Klick öffnet rechts den Chat neben der Seite. Man sieht also, was
 * Aven gerade ändert. Gleiche Logik wie im Blatt (AiControl). Ab Plus.
 * ⌘J / Strg J öffnet und schließt, Escape schließt.
 */
export default function AvenDock({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") { e.preventDefault(); setUsed(true); setOpen((v) => !v); }
      else if (e.key === "Escape" && !document.querySelector("[role=dialog][aria-modal=true]")) setOpen(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("aven-open", open);
    return () => document.documentElement.classList.remove("aven-open");
  }, [open]);

  return (
    <>
      <button type="button" className={`avd-btn ${open ? "is-off" : ""}`} onClick={() => { setUsed(true); setOpen(true); }} aria-label={t("avd.open")} aria-expanded={open} tabIndex={open ? -1 : 0}>
        <span className="avd-iris"><Iris size={46} tone="weiss" state="thinking" /></span>
        <span className="avd-word">{t("avd.ask")}<kbd>⌘J</kbd></span>
      </button>
      <aside className={`avd ${open ? "is-open" : ""}`} aria-label="Aven" inert={!open}>
        <button type="button" className="avd-x" onClick={() => setOpen(false)} aria-label={t("common.close")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        {used && <AiControl isAdmin={isAdmin} dock />}
      </aside>
    </>
  );
}
