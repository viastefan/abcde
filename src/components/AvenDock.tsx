"use client";

import { useEffect, useRef, useState } from "react";
import { avenChime } from "@/lib/chime";
import AiControl from "./AiControl";
import { useT } from "@/lib/i18n/client";

/**
 * Nello am Desktop (Stefan, 15.12.2026): die Iris oben neben dem Plus (AppTopBar)
 * ist die Taste, ein Klick öffnet rechts den Chat neben der Seite. Man sieht also, was
 * Nello gerade ändert. Gleiche Logik wie im Blatt (AiControl). Ab Plus.
 * ⌘J / Strg J öffnet und schließt, Escape schließt.
 */
export default function AvenDock({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);

  const toggleRef = useRef<() => void>(() => {});
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") { e.preventDefault(); toggleRef.current(); }
      else if (e.key === "Escape" && !document.querySelector("[role=dialog][aria-modal=true]")) setOpen(false);
    };
    // Beim Öffnen: kurzer Zweiklang, damit man hört, dass man bei Nello ist (lib/chime.ts).
    const toggle = () => { setUsed(true); setOpen((v) => { if (!v) avenChime(); return !v; }); };
    toggleRef.current = toggle;
    window.addEventListener("keydown", key);
    window.addEventListener("schifta:aven-dock", toggle);
    // Blendet die Iris neben dem Plus ein (AppTopBar).
    document.documentElement.classList.add("has-aven");
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("schifta:aven-dock", toggle);
      document.documentElement.classList.remove("has-aven");
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("aven-open", open);
    return () => document.documentElement.classList.remove("aven-open");
  }, [open]);

  return (
    <>
      <aside className={`avd ${open ? "is-open" : ""}`} aria-label="Nello" inert={!open}>
        <button type="button" className="avd-x" onClick={() => setOpen(false)} aria-label={t("common.close")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        {used && <AiControl isAdmin={isAdmin} dock />}
      </aside>
    </>
  );
}
