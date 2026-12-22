"use client";

import { useEffect, useRef, useState } from "react";
import Iris from "@/components/Iris";
import { useT } from "@/lib/i18n/client";

/**
 * Aven zum Anhören (Stefan, 22.12.2026): eine Taste spielt Avens Begrüßung, der gesprochene Satz
 * läuft dabei als Text mit. Klein auf der Startseite, groß (`gross`) auf der KI-Seite.
 * Ton: public/media/aven/aven-hallo.mp3 (ElevenLabs, Stimme Leon).
 */
const ZEILEN: [number, number, string][] = [[0, 1.6, "site.ah.z1"], [1.6, 4.8, "site.ah.z2"], [4.8, 7.1, "site.ah.z3"], [7.1, 8.5, "site.ah.z4"], [8.5, 11, "site.ah.z5"]];

export default function AvenHoeren({ gross = false }: { gross?: boolean }) {
  const { t } = useT();
  const a = useRef<HTMLAudioElement>(null);
  const [an, setAn] = useState(false);
  const [z, setZ] = useState("");

  useEffect(() => {
    const el = a.current;
    if (!el) return;
    const lauf = () => setZ(ZEILEN.find(([von, bis]) => el.currentTime >= von && el.currentTime < bis)?.[2] ?? "");
    const ende = () => { setAn(false); setZ(""); };
    el.addEventListener("timeupdate", lauf); el.addEventListener("ended", ende); el.addEventListener("pause", () => setAn(false));
    return () => { el.removeEventListener("timeupdate", lauf); el.removeEventListener("ended", ende); };
  }, []);

  const klick = () => {
    const el = a.current;
    if (!el) return;
    if (an) { el.pause(); return; }
    if (el.ended) el.currentTime = 0;
    el.play().then(() => setAn(true)).catch(() => setAn(false));
  };

  const Taste = (
    <button type="button" className={`ah-taste ${an ? "is-an" : ""}`} aria-pressed={an} onClick={klick}>
      <span className="ah-ic" aria-hidden>
        {an
          ? <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><rect x="2.5" y="2" width="3.2" height="10" rx="1" /><rect x="8.3" y="2" width="3.2" height="10" rx="1" /></svg>
          : <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><path d="M4 2.2v9.6a.6.6 0 0 0 .92.5l7.3-4.8a.6.6 0 0 0 0-1L4.92 1.7A.6.6 0 0 0 4 2.2z" /></svg>}
      </span>
      <span>{t(an ? "site.ah.aus" : "site.ah.an")}</span>
      <span className="ah-welle" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ animationDelay: `${i * 0.12}s` }} />)}</span>
    </button>
  );
  /* eslint-disable-next-line jsx-a11y/media-has-caption */
  const Ton = <audio ref={a} src="/media/aven/aven-hallo.mp3" preload="none" />;

  if (!gross) return <div className="ah">{Ton}{Taste}{an && z ? <p key={z} className="ah-z" aria-live="polite">{t(z)}</p> : null}</div>;
  return (
    <section className={`ah-gross ${an ? "is-an" : ""}`} aria-label={t("site.ah.an")}>
      {Ton}
      <i className="ah-raster" aria-hidden />
      <span className="ah-iris" aria-hidden><Iris state={an ? "generating" : "idle"} size={132} tone="blau" /></span>
      <p key={z || "ruhe"} className="ah-satz" aria-live="polite">{t(z || "site.ah.z1")}</p>
      {Taste}
      <small>{t("site.ah.hinweis")}</small>
    </section>
  );
}
