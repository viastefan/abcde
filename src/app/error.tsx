"use client";

/**
 * Fehler-Grenze für die ganze App (Stefan-Befund 11.12.2026, 18:32 Uhr:
 * „Application error: a client-side exception has occurred" ersetzte
 * die komplette Ansicht). Ohne diese Grenze wirft Next.js bei JEDEM
 * Client-Fehler die rohe Fehler-Seite über alles — ein einzelner
 * Komponenten-Fehler darf aber nie die ganze App lahmlegen. Hier
 * landet der Nutzer auf einer ruhigen Wiederherstellungs-Ansicht:
 * „Erneut versuchen" rendert den Bereich neu; „App neu laden" räumt
 * Service Worker + Caches weg (heilt veraltete Stand-Altdaten auf dem
 * Gerät) und lädt frisch vom Server.
 */
import { useEffect } from "react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Nur in die Konsole — keine Fehlermeldung an den Nutzer als Text.
    console.error("[schifta] Ansicht-Fehler:", error);
  }, [error]);

  async function hardReload() {
    try {
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      /* Aufräumen ist Best-Effort — neu geladen wird trotzdem. */
    }
    window.location.href = window.location.pathname || "/";
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-6 text-center">
      <p className="text-[22px] font-bold leading-tight tracking-tight">Das hat kurz geklemmt.</p>
      <p className="mt-2 text-[15px] font-medium leading-[1.5] text-soft">
        Die Ansicht konnte nicht laden. Deine Daten sind sicher gespeichert — versuch es einfach noch einmal.
      </p>
      <div className="mt-6 flex w-full flex-col gap-2.5">
        <button
          type="button"
          onClick={() => reset()}
          className="w-full rounded-full bg-primary py-3.5 text-[15.5px] font-bold text-white transition hover:bg-primary/85"
        >
          Erneut versuchen
        </button>
        <button
          type="button"
          onClick={() => void hardReload()}
          className="w-full rounded-full bg-fill py-3.5 text-[15.5px] font-semibold transition hover:bg-line"
        >
          App komplett neu laden
        </button>
      </div>
    </main>
  );
}
