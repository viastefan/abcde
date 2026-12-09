"use client";

import { useEffect } from "react";

/** Registriert den Service Worker (nur im Browser, still im Hintergrund). */
export default function PwaRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* PWA ist ein Zusatz — ohne ihn läuft die App normal weiter. */
      });
    }
  }, []);
  return null;
}
