"use client";

import { useEffect } from "react";

/**
 * Registriert den Service Worker (nur im Browser, still im Hintergrund)
 * und heilt Lade-Fehler nach Deployments von selbst: Schlägt das Laden
 * eines JS-Chunks fehl (auf dem Gerät liegt noch ein älterer Stand),
 * wird EINMAL automatisch frisch geladen — geschützt über einen
 * Zeitstempel, damit keine Schleife entsteht. Befund 11.12.2026:
 * „Application error: a client-side exception" beim Laden auf einem
 * Gerät mit Altbestand.
 */
const RELOAD_KEY = "schifta:chunk-reload-at";

function isChunkError(message: string): boolean {
  return (
    /ChunkLoadError/i.test(message) ||
    /Loading chunk [\d]+ failed/i.test(message) ||
    /Failed to fetch dynamically loaded module/i.test(message) ||
    /Importing a module script failed/i.test(message)
  );
}

export default function PwaRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* PWA ist ein Zusatz — ohne ihn läuft die App normal weiter. */
      });
    }
    const onError = (event: ErrorEvent) => {
      const message = event.message || (event.error instanceof Error ? event.error.message : "");
      if (!isChunkError(message)) return;
      try {
        const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
        if (Date.now() - last < 60_000) return; // Schleifen-Schutz
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
      } catch {
        return;
      }
      window.location.reload();
    };
    window.addEventListener("error", onError);
    return () => window.removeEventListener("error", onError);
  }, []);
  return null;
}
