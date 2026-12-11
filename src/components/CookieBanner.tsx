"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CONSENT_OPEN_EVENT, readConsent, writeConsent } from "@/lib/consent";

/**
 * Cookie-Banner im Praxio-Stil (Stefan, 11.12.2026): helle Glas-Karte,
 * unten mittig über der Seite schwebend, Titel, EIN Satz, drei Pillen
 * in einer Reihe (Akzeptieren dunkel, Rest hell). Sanftes Einfahren.
 *
 * Echte Logik (lib/consent.ts): Die Wahl wird gespeichert und wirkt —
 * die anonyme Statistik (Vercel Web Analytics, cookiefrei) lädt erst
 * nach Zustimmung; Ablehnen und „Nur notwendige" lassen sie aus.
 * Widerruf jederzeit über den Fuß-Link „Cookie-Einstellungen".
 * Der Banner erscheint nur auf der öffentlichen Website — in der App,
 * im Login und in der eingebetteten Demo hat er nichts verloren.
 */
const HIDDEN_PREFIXES = ["/app", "/login", "/register", "/demo-start", "/einladung", "/passwort-setzen"];

export default function CookieBanner() {
  const pathname = usePathname() || "/";
  const [visible, setVisible] = useState(false);
  const [entered, setEntered] = useState(false);

  const hidden = HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  const show = useCallback(() => {
    setVisible(true);
    // Einfahr-Animation erst nach dem Mount anstoßen (Übergang greift).
    requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
  }, []);

  useEffect(() => {
    if (hidden) return;
    if (!readConsent()) {
      const t = setTimeout(show, 600);
      return () => clearTimeout(t);
    }
  }, [hidden, show]);

  useEffect(() => {
    const onOpen = () => show();
    window.addEventListener(CONSENT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, onOpen);
  }, [show]);

  if (hidden || !visible) return null;

  const choose = (statistics: boolean) => {
    writeConsent(statistics);
    setEntered(false);
    setTimeout(() => setVisible(false), 220);
  };

  return (
    <div
      role="dialog"
      aria-label="Cookie-Hinweis"
      className={`fixed bottom-3 left-1/2 z-[80] w-[min(480px,calc(100vw-24px))] -translate-x-1/2 rounded-[14px] bg-white/85 p-3 shadow-[0_10px_32px_rgba(5,10,31,0.16)] ring-1 ring-black/5 backdrop-blur-[22px] transition-all duration-300 ease-out sm:bottom-5 sm:left-6 sm:w-[min(540px,calc(100vw-48px))] sm:translate-x-0 sm:p-4 ${
        entered ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
      }`}
      style={{ WebkitBackdropFilter: "blur(22px) saturate(1.4)", backdropFilter: "blur(22px) saturate(1.4)" }}
    >
      <strong className="text-[13px] font-bold tracking-tight text-ink sm:text-[14px]">Wir schätzen deine Privatsphäre</strong>
      <p className="mt-[3px] text-[12px] leading-[1.4] text-soft sm:text-[12.5px]">
        Schifta läuft ohne Werbe-Tracker. Nur mit deiner Zustimmung messen wir anonym und cookiefrei,
        wie diese Website genutzt wird — sonst läuft nur, was für den Betrieb nötig ist.{" "}
        <a href="/datenschutz" className="font-semibold text-primary underline-offset-2 hover:underline">
          Datenschutz
        </a>
      </p>
      <div className="mt-2 flex flex-nowrap gap-1.5">
        <button
          type="button"
          onClick={() => choose(true)}
          className="flex-1 whitespace-nowrap rounded-full bg-ink px-2.5 py-1.5 text-[12px] font-semibold text-white transition hover:bg-ink/85"
        >
          Alle akzeptieren
        </button>
        <button
          type="button"
          onClick={() => choose(false)}
          className="flex-1 whitespace-nowrap rounded-full bg-fill px-2.5 py-1.5 text-[12px] font-semibold text-ink transition hover:bg-line"
        >
          Nur notwendige
        </button>
        <button
          type="button"
          onClick={() => choose(false)}
          className="flex-1 whitespace-nowrap rounded-full bg-fill px-2.5 py-1.5 text-[12px] font-semibold text-ink transition hover:bg-line"
        >
          Alle ablehnen
        </button>
      </div>
    </div>
  );
}

/** Fuß-Link „Cookie-Einstellungen": öffnet den Banner erneut (Widerruf). */
export function ConsentOpenButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        import("@/lib/consent").then((m) => m.openConsentBanner());
      }}
      className={className}
    >
      Cookie-Einstellungen
    </button>
  );
}
