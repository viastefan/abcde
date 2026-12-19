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
      <h1>{t("mg.title")} <span>{t("mg.sub")}</span></h1>
      <a href={store || "/download"} className="mg-main">
        {store ? ios ? <AppleMark size={21} /> : <PlayMark size={19} /> : null}
        <span>{t(store ? (ios ? "mg.ios" : "mg.android") : "mg.get")}</span>
      </a>
      <button type="button" onClick={pass}>{t("mg.pass")}</button>
    </main>
  );
}
