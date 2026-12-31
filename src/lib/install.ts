"use client";

/**
 * Installations-Logik der Web-App (PWA) — eine Stelle für alle
 * „App installieren"-Knöpfe (Website, Login, Karten).
 *
 * Gegenüber dem Festag-Muster (PwaInstallBanner) an drei Stellen
 * vertieft, weil dort Logik verloren ging:
 *  1. Das `beforeinstallprompt`-Ereignis wird MODULWEIT beim ersten
 *     Import gefangen (Singleton), nicht erst im Effect einer
 *     Komponente — ein spät montierter Knopf verpasst den nativen
 *     Dialog sonst für immer.
 *  2. Das Ereignis ist EINWEG: Nach `userChoice` (egal ob angenommen
 *     oder abgelehnt) wird es verworfen — ein zweiter `prompt()`-
 *     Aufruf würde werfen. Die Weiche fällt dann auf Anleitung bzw.
 *     Web-App zurück.
 *  3. iPadOS meldet sich als „Macintosh" — erkannt über
 *     `maxTouchPoints > 1`, sonst bekäme das iPad die Desktop-Weiche.
 *
 * Plattform-Weiche der Knöpfe:
 *  - Standalone (installiert gestartet) → gar kein Knopf.
 *  - Natives Ereignis vorhanden → echter Installations-Dialog.
 *  - iOS (Safari & Co.) → Anleitung (Teilen → Zum Home-Bildschirm).
 *  - Android ohne Ereignis → Anleitung (Menü → App installieren).
 *  - macOS-Safari → Anleitung (Ablage → „Zum Dock hinzufügen").
 *  - Desktop sonst ohne Ereignis → „Web-App öffnen" (der
 *    funktionierende Weg), nie ein toter Installieren-Knopf.
 */

import { useEffect, useState } from "react";

export type InstallPlatform = "ios" | "android" | "desktop";
export type PromptOutcome = "accepted" | "dismissed" | "unavailable";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export interface InstallState {
  /** Erst nach dem Mount gesetzt — davor nichts Plattform-Spezifisches rendern (SSR/Hydration). */
  ready: boolean;
  /** App läuft installiert (display-mode: standalone oder iOS-`navigator.standalone`). */
  standalone: boolean;
  platform: InstallPlatform;
  /** Ein natives Installations-Ereignis liegt bereit. */
  canPrompt: boolean;
  /** Desktop-Safari (macOS): installiert per „Zum Dock hinzufügen" — eigener Anleitungs-Weg. */
  macSafari: boolean;
}

/* ---------- Singleton: Ereignis + Abo ---------- */

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let appInstalled = false;
let listening = false;
const subscribers = new Set<() => void>();

function emit() {
  subscribers.forEach((fn) => fn());
}

function ensureListening() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    // Browser-eigene Mini-Infobar unterdrücken — der Dialog startet
    // ausschließlich über unsere Knöpfe.
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    appInstalled = true;
    emit();
  });
}

/* ---------- Erkennung ---------- */

/** Läuft in der Desktop-App für Mac oder Windows (Ordner desktop/). */
export const istDesktopApp = () => typeof navigator !== "undefined" && /Stundello-Desktop\//.test(navigator.userAgent);

export function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  if (istDesktopApp()) return true;
  if (window.matchMedia?.("(display-mode: standalone)").matches) return true;
  // iOS kennt kein display-mode im Browser — eigenes Flag der installierten Web-App.
  return Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

export function detectPlatform(): InstallPlatform {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua)) return "ios";
  // iPadOS ≥ 13 tarnt sich als Mac — Touch-Punkte verraten es.
  if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

function snapshot(): InstallState {
  const platform = detectPlatform();
  const ua = navigator.userAgent || "";
  return {
    ready: true,
    standalone: detectStandalone() || appInstalled,
    platform,
    canPrompt: deferredPrompt !== null,
    macSafari:
      platform === "desktop" &&
      /Safari/i.test(ua) &&
      !/Chrome|Chromium|Edg|OPR/i.test(ua) &&
      navigator.platform === "MacIntel" &&
      navigator.maxTouchPoints === 0,
  };
}

const SSR_STATE: InstallState = {
  ready: false,
  standalone: false,
  platform: "desktop",
  canPrompt: false,
  macSafari: false,
};

/* ---------- Hook ---------- */

export function useInstall(): InstallState & {
  promptInstall: () => Promise<PromptOutcome>;
} {
  const [state, setState] = useState<InstallState>(SSR_STATE);

  useEffect(() => {
    ensureListening();
    const update = () => setState(snapshot());
    subscribers.add(update);
    update();
    // Moduswechsel (z. B. Fenster wird zur installierten App) live mitnehmen.
    const mq = window.matchMedia?.("(display-mode: standalone)");
    mq?.addEventListener?.("change", update);
    return () => {
      subscribers.delete(update);
      mq?.removeEventListener?.("change", update);
    };
  }, []);

  return { ...state, promptInstall };
}

/** Nativen Dialog zeigen. Das Ereignis ist danach in jedem Fall verbraucht. */
export async function promptInstall(): Promise<PromptOutcome> {
  const evt = deferredPrompt;
  if (!evt) return "unavailable";
  // Vor dem await verwerfen: ein paralleler zweiter Aufruf darf nicht
  // dasselbe Ereignis erneut feuern.
  deferredPrompt = null;
  emit();
  try {
    await evt.prompt();
    const choice = await evt.userChoice;
    if (choice.outcome === "accepted") appInstalled = true;
    emit();
    return choice.outcome;
  } catch {
    return "unavailable";
  }
}
