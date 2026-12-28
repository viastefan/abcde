"use client";

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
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
const HIDDEN_PREFIXES = ["/r", "/betreiber", "/anfragen", "/verbinden", "/app", "/login", "/register", "/demo-start", "/einladung", "/passwort-setzen"];

export default function CookieBanner() {
  const { t } = useT();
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
      const timer = setTimeout(show, 600);
      return () => clearTimeout(timer);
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
      aria-label={t("site.footer.cookies")}
      className={`ck-karte fixed bottom-3 left-1/2 z-[80] w-[min(480px,calc(100vw-24px))] -translate-x-1/2 rounded-[14px] bg-paper/92 p-3 text-ink shadow-[0_10px_32px_rgba(13, 14, 15,0.22)] backdrop-blur-[22px] transition-all duration-300 ease-out sm:bottom-5 sm:left-6 sm:w-[min(540px,calc(100vw-48px))] sm:translate-x-0 sm:p-4 ${
        entered ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
      }`}
      style={{ WebkitBackdropFilter: "blur(22px) saturate(1.4)", backdropFilter: "blur(22px) saturate(1.4)" }}
    >
      <strong className="text-[15px] font-bold tracking-tight text-ink">{t("site.ck.title")}</strong>
      <p className="mt-[3px] text-[14px] leading-[1.4] text-soft">
        {t("site.ck.text")}{" "}
        <a href="/datenschutz" className="font-semibold text-link underline-offset-2 hover:underline">
          {t("site.ck.privacy")}
        </a>
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => choose(true)}
          className="flex-auto whitespace-nowrap rounded-full bg-primary px-3 py-2 text-[14px] font-semibold text-white transition hover:bg-primary/85"
        >
          {t("site.ck.all")}
        </button>
        <button
          type="button"
          onClick={() => choose(false)}
          className="ck-ruhig flex-auto whitespace-nowrap rounded-full bg-fill px-3 py-2 text-[14px] font-semibold text-ink transition hover:bg-line"
        >
          {t("site.ck.need")}
        </button>
        <button
          type="button"
          onClick={() => choose(false)}
          className="ck-ruhig flex-auto whitespace-nowrap rounded-full bg-fill px-3 py-2 text-[14px] font-semibold text-ink transition hover:bg-line"
        >
          {t("site.ck.none")}
        </button>
      </div>
    </div>
  );
}

/** Fuß-Link „Cookie-Einstellungen": öffnet den Banner erneut (Widerruf). */
export function ConsentOpenButton({ className = "" }: { className?: string }) {
  const { t } = useT();
  return (
    <button
      type="button"
      onClick={() => {
        import("@/lib/consent").then((m) => m.openConsentBanner());
      }}
      className={className}
    >
      {t("site.footer.cookies")}
    </button>
  );
}
