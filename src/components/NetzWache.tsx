"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { NETZ_EVENT, netzWeg } from "@/lib/netzwache";

/** Kam auf einer eingebetteten Seite nichts an, steht genau das da, mittig wie in der App. Kommt das Netz wieder, lädt sie von selbst. */
export default function NetzWache() {
  const { t } = useT();
  const [weg, setWeg] = useState(false);
  useEffect(() => {
    const lies = () => setWeg(netzWeg());
    lies();
    window.addEventListener(NETZ_EVENT, lies);
    return () => window.removeEventListener(NETZ_EVENT, lies);
  }, []);
  useEffect(() => {
    if (!weg) return;
    const neu = () => window.location.reload();
    window.addEventListener("online", neu);
    return () => window.removeEventListener("online", neu);
  }, [weg]);
  if (!weg) return null;
  return (
    <div className="netz-weg" role="alert">
      <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 3l18 18M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10.7 5M19 12.9a10 10 0 0 0-2-1.5M12 20h.01" />
      </svg>
      <h2>{t("net.title")}</h2>
      <p>{t("net.text")}</p>
      <button type="button" className="press" onClick={() => window.location.reload()}>{t("common.retry")}</button>
    </div>
  );
}
