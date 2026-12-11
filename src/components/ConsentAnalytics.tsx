"use client";

import { useEffect, useState } from "react";
import { Analytics } from "@vercel/analytics/next";
import { CONSENT_CHANGED_EVENT, readConsent, type ConsentState } from "@/lib/consent";

/**
 * Vercel Web Analytics — cookiefreie, anonyme Besucher-Messung —
 * wird AUSSCHLIESSLICH nach Statistik-Zustimmung im Cookie-Banner
 * geladen (lib/consent.ts). Ohne Wahl oder bei Ablehnung rendert
 * diese Komponente nichts; ein Widerruf entlädt sie wieder.
 */
export default function ConsentAnalytics() {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    setAllowed(Boolean(readConsent()?.statistics));
    const onChange = (e: Event) => {
      setAllowed(Boolean((e as CustomEvent<ConsentState>).detail?.statistics));
    };
    window.addEventListener(CONSENT_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, onChange);
  }, []);

  if (!allowed) return null;
  return <Analytics />;
}
