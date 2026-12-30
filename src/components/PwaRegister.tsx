"use client";

import { useEffect } from "react";
import { everyActive } from "@/lib/active";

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
const SW_RELOAD_KEY = "schifta:sw-reload-at";
const VERSION_RELOAD_KEY = "schifta:version-reload-at";
const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || "";

/** Ist ein neuerer Stand live als der, der gerade läuft? Dann einmal frisch laden. */
async function checkVersion() {
  if (!BUILD_ID) return;
  try {
    const res = await fetch(`/api/version?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return;
    const { id } = (await res.json()) as { id?: string };
    if (!id || id === BUILD_ID) return;
    // Je neuem Stand höchstens EIN Neuladen — nie eine Schleife.
    if (sessionStorage.getItem("schifta:version-tried") === id) return;
    sessionStorage.setItem("schifta:version-tried", id);
    guardedReload(VERSION_RELOAD_KEY);
  } catch {
    /* Offline — beim nächsten Mal. */
  }
}

function guardedReload(key: string) {
  try {
    const last = Number(sessionStorage.getItem(key) || 0);
    if (Date.now() - last < 60_000) return; // Schleifen-Schutz
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    return;
  }
  window.location.reload();
}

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
    let interval: number | undefined;
    let reg: ServiceWorkerRegistration | undefined;
    // Auf localhost kein Service-Worker und kein Versions-Check: sonst zeigt der Browser alte Stände.
    if (process.env.NODE_ENV === "development") {
      navigator.serviceWorker?.getRegistrations().then((l) => l.forEach((r) => void r.unregister())).catch(() => {});
      return;
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") void checkVersion();
      if (document.visibilityState === "visible" && reg) {
        reg.update().catch(() => {
          /* Offline o. Ä. — der nächste Start prüft erneut. */
        });
      }
    };
    void checkVersion();
    // Nur, solange jemand da ist (lib/active): ein vergessenes Fenster fragte sonst Tag und Nacht alle drei Minuten.
    const versionTimer = everyActive(() => void checkVersion(), 10 * 60_000);
    if (!("serviceWorker" in navigator)) {
      window.addEventListener("pageshow", onVisible);
      window.addEventListener("focus", onVisible);
      document.addEventListener("visibilitychange", onVisible);
    }
    if ("serviceWorker" in navigator) {
      // Update-Weg wasserdicht (12.12.2026): Aktiv pruefen statt auf den
      // Browser-Zyklus warten — beim Registrieren, bei jeder Rueckkehr
      // in den Vordergrund und alle 30 Minuten. Uebernimmt ein neuer
      // Worker (controllerchange) und es gab schon einen alten, laedt
      // die App EINMAL frisch (Schleifen-Schutz wie beim Chunk-Fix).
      // So landet jedes Deployment sicher auf dem Geraet, statt dass
      // eine langlebige PWA den Alt-Stand festhaelt.
      let hadController = Boolean(navigator.serviceWorker.controller);
      const onControllerChange = () => {
        if (hadController) guardedReload(SW_RELOAD_KEY);
        hadController = true;
      };
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
      navigator.serviceWorker
        .register("/sw.js")
        .then((r) => {
          reg = r;
          r.update().catch(() => {});
          interval = everyActive(() => r.update().catch(() => {}), 30 * 60_000);
          window.addEventListener("pageshow", onVisible);
          window.addEventListener("focus", onVisible);
          document.addEventListener("visibilitychange", onVisible);
        })
        .catch(() => {
          /* PWA ist ein Zusatz — ohne ihn läuft die App normal weiter. */
        });
    }
    const onError = (event: ErrorEvent) => {
      const message = event.message || (event.error instanceof Error ? event.error.message : "");
      if (!isChunkError(message)) return;
      guardedReload(RELOAD_KEY);
    };
    window.addEventListener("error", onError);
    return () => {
      window.removeEventListener("error", onError);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.removeEventListener("focus", onVisible);
      if (interval) window.clearInterval(interval);
      window.clearInterval(versionTimer);
    };
  }, []);
  return null;
}
