"use client";

/**
 * Handy im Browser (Stefan, 16.12.2026): hier geht es in die App. Nur im Notfall
 * arbeitet man im Browser weiter, das gilt dann bis zum Schließen des Browsers.
 * Wer Stundello auf dem Home-Bildschirm hat, kommt sofort durch. Wann die Seite
 * erscheint, entscheidet der Server (lib/mobile-gate.ts), so blitzt nichts auf.
 */
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { detectStandalone } from "@/lib/install";
import { LogoLoader } from "./Logo";
import { AppleMark, PlayMark } from "./StoreBadges";

const pass = () => {
  document.cookie = "schifta-browser=1; Path=/; SameSite=Lax; Secure";
  window.location.reload();
};

export default function MobileGate({ ios, store }: { ios: boolean; store: string }) {
  const { t } = useT();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (detectStandalone()) pass();
    else setShow(true);
  }, []);
  return (
    <main className={`mg ${show ? "is-in" : ""}`}>
      <div className="mg-iris" aria-hidden>{show && <LogoLoader size={190} once />}</div>
      {store ? (
        <>
          <h1>{t("mg.title")} <span>{t("mg.sub")}</span></h1>
          <a href={store} className="mg-main">
            {ios ? <AppleMark size={21} /> : <PlayMark size={19} />}
            <span>{t(ios ? "mg.ios" : "mg.android")}</span>
          </a>
          <button type="button" onClick={pass}>{t("mg.pass")}</button>
        </>
      ) : (
        // Noch keine App im Store (Stefan, 28.12.2026: „Bald"): der Browser ist der normale Weg, nicht der Notfall.
        <>
          <h1>{t("mg.bald.title")} <span>{t("mg.bald.sub")}</span></h1>
          <button type="button" className="mg-main" onClick={pass}><span>{t("mg.bald.go")}</span></button>
        </>
      )}
    </main>
  );
}
