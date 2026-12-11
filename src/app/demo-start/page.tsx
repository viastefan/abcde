"use client";

import { useEffect, useState } from "react";
import KiFigur from "@/components/KiFigur";

/**
 * Demo-Einstieg für die Einbettung auf der Website (interaktive
 * Website, 11.12.2026): Diese Seite wird im Geräte-Rahmen der
 * Startseite geladen, legt per POST /api/auth/demo eine Demo-Sitzung
 * an (Beispiel-Daten, keine echten Konten) und wechselt dann in die
 * echte App unter /app. Nur diese Route + die App mit Demo-Sitzung
 * dürfen eingebettet werden (Middleware, frame-ancestors 'self') —
 * die authentifizierte App bleibt DENY.
 */
export default function DemoStartPage() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ as: "lead" }),
        });
        if (!res.ok) throw new Error("demo failed");
        // Eingebettet (Website-Vorschau): begrenzte Vorschau — nur der
        // Anfang der App ist zu sehen, kein Durchscrollen durch alles
        // (Stefan, 11.12.2026, 16:09 Uhr). Im Vollbild (eigener Tab)
        // läuft die Demo uneingeschränkt.
        const embedded = window.self !== window.top;
        if (!cancelled) window.location.replace(embedded ? "/app?preview=1" : "/app");
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-paper px-8 text-center">
      <KiFigur variante="blau" zustand={failed ? "ruhig" : "denken"} className="h-20 w-20" />
      {failed ? (
        <>
          <p className="text-[15px] font-medium leading-[1.5] text-soft">
            Die Demo konnte gerade nicht starten. Bitte lade die Seite neu.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white"
          >
            Nochmal versuchen
          </button>
        </>
      ) : (
        <p className="text-[15px] font-medium text-soft">Demo wird geladen …</p>
      )}
    </main>
  );
}
