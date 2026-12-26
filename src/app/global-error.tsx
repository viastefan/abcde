"use client";

/**
 * Letzte Fehler-Grenze (Root-Layout-Ebene): Fängt Fehler ab, die schon
 * im Grundgerüst auftreten. Eigenes <html>/<body>, bewusst ohne
 * App-Styles — inline gestaltet, damit sie auch dann trägt, wenn das
 * CSS/Chunk-Laden selbst das Problem ist. Button räumt Service Worker
 * + Caches weg und lädt frisch (heilt Altbestände auf dem Gerät).
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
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
      /* Best-Effort */
    }
    window.location.href = "/";
  }

  return (
    <html lang="de">
      <body
        style={{
          margin: 0,
          fontFamily: "system-ui, -apple-system, sans-serif",
          background: "#ffffff",
          color: "#081023",
        }}
      >
        <main
          style={{
            minHeight: "100dvh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            textAlign: "center",
          }}
        >
          <p style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Das hat kurz geklemmt.</p>
          <p style={{ fontSize: 15, lineHeight: 1.5, color: "#5a5f6a", marginTop: 8, maxWidth: 340 }}>
            Stundello konnte nicht starten. Deine Daten sind sicher gespeichert.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: 24,
              width: "100%",
              maxWidth: 320,
              padding: "14px 20px",
              borderRadius: 999,
              border: "none",
              background: "#0a1329",
              color: "#fff",
              fontSize: 15.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Erneut versuchen
          </button>
          <button
            type="button"
            onClick={() => void hardReload()}
            style={{
              marginTop: 10,
              width: "100%",
              maxWidth: 320,
              padding: "14px 20px",
              borderRadius: 999,
              border: "none",
              background: "#f1f1f1",
              color: "#081023",
              fontSize: 15.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            App komplett neu laden
          </button>
        </main>
      </body>
    </html>
  );
}
