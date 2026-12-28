"use client";

import { useEffect, useState } from "react";
import { useInstall } from "@/lib/install";
import { APPSTORE_DA } from "@/lib/stores";
import { CONSENT_CHANGED_EVENT, readConsent } from "@/lib/consent";
import { useT } from "@/lib/i18n/client";
import Iphone from "./site/Iphone";
import StoreBadges from "./StoreBadges";

/**
 * Fester Hinweis unten auf der Startseite (Stefan, 16.12.2026): Stundello
 * gibt es jetzt als iOS-App, dazu App Store und Google Play. Lässt sich
 * schließen (merkt sich das nur für diesen Besuch), fehlt in der
 * installierten App.
 */
export default function AppStoreBar() {
  const { t } = useT();
  const { standalone } = useInstall();
  const [shown, setShown] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    try { if (sessionStorage.getItem("schifta-storebar") === "x") { setGone(true); return; } } catch { /* egal */ }
    // Erst nach der Cookie-Wahl, damit sich beide Hinweise nicht überdecken.
    let id = 0;
    const go = () => { window.clearTimeout(id); id = window.setTimeout(() => setShown(true), 900); };
    if (readConsent()) go();
    window.addEventListener(CONSENT_CHANGED_EVENT, go);
    return () => { window.clearTimeout(id); window.removeEventListener(CONSENT_CHANGED_EVENT, go); };
  }, []);

  if (standalone || gone) return null;
  return (
    <aside className={`storebar${shown ? " is-on" : ""}`} aria-label={t(APPSTORE_DA ? "site.stores.title" : "site.stores.bald.title")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span className="storebar-bild" aria-hidden><Iphone src="/media/handy/heute.webp?v=11" /></span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="storebar-i ic-h" src="/icons/apple-touch-icon.png?v=101" alt="" width={44} height={44} draggable={false} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="storebar-i ic-d" src="/icons/apple-touch-icon-dark.png?v=101" alt="" width={44} height={44} draggable={false} />
      <p className="storebar-t">{t(APPSTORE_DA ? "site.stores.title" : "site.stores.bald.title")}</p>
      <p className="storebar-s">{t(APPSTORE_DA ? "site.stores.sub" : "site.stores.bald.sub")}</p>
      <StoreBadges />
      <button
        type="button"
        className="storebar-x"
        aria-label={t("site.stores.close")}
        onClick={() => {
          setGone(true);
          try { sessionStorage.setItem("schifta-storebar", "x"); } catch { /* egal */ }
        }}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M2 2l8 8M10 2l-8 8" /></svg>
      </button>
    </aside>
  );
}
