"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** App-Seiten tragen die volle Gestaltung (globals.css), die Website nur ihren Auszug. Gleiche Liste wie APP in scripts/website-css.cjs. */
const APP = /^\/(anfragen|app|archiv|betreiber|demo-start|einladung|marktplatz|neu|passwort-setzen|pruefen|r|start2|verbinden|wunschliste)(\/|$)/;

/**
 * Wer aus der App ohne Neuladen auf die Website geht und wieder zurück, hätte beide Gestaltungen in falscher Reihenfolge im Kopf der Seite.
 * Nur dann lädt die App beim Zurückkommen einmal frisch. Von der Website in die App passt die Reihenfolge immer.
 */
let warApp = false, danachWebsite = false;
export default function Zonen() {
  const pfad = usePathname() || "/";
  useEffect(() => {
    if (!APP.test(pfad)) { danachWebsite = warApp; return; }
    if (danachWebsite) { window.location.reload(); return; }
    warApp = true;
  }, [pfad]);
  return null;
}
