"use client";

import { useEffect, useState } from "react";
import { getPageAction, PAGE_ACTION_EVENT, type PageActionDef } from "@/lib/pageAction";

/**
 * In den Apps fehlt der Kopf der Web-App und damit das „+": Geräte anlegen, Dokumente hochladen und neue Objekte waren dort
 * nicht zu erreichen, sobald etwas in der Liste stand (31.12.2026). Deshalb schwebt die Aktion der Seite unten rechts.
 */
export default function EmbedPlus() {
  const [a, setA] = useState<PageActionDef | null>(null);
  useEffect(() => {
    const lies = () => setA(getPageAction());
    lies();
    window.addEventListener(PAGE_ACTION_EVENT, lies);
    return () => window.removeEventListener(PAGE_ACTION_EVENT, lies);
  }, []);
  if (!a) return null;
  return (
    <button type="button" className="embed-plus press" aria-label={a.label} onClick={() => a.run()}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={a.icon === "upload" ? "M12 19V6M6.5 11 12 5.5 17.5 11" : "M12 5v14M5 12h14"} />
      </svg>
    </button>
  );
}
