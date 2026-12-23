"use client";

import { useEffect, useRef, useState } from "react";
import Iris from "@/components/Iris";
import { useT } from "@/lib/i18n/client";

/**
 * Aven zum Anhören (Stefan, 22.12.2026): Die Aven-Kugel selbst ist die Taste, das Abspiel-Zeichen
 * sitzt in ihrer Mitte, ohne Kasten drumherum. Der gesprochene Satz läuft als Text mit.
 * Klein auf der Startseite, groß (`gross`) auf der KI-Seite.
 * Ton: public/media/aven/aven-hallo.mp3 (ElevenLabs, noch Stimme Leon). Offen (Stefan, 23.12.2026): Aven soll mit
 * Stefans eigener Stimme sprechen und deutsch mit langem a („Ahwen" im Sprechtext, angezeigt wird „Aven").
 * Die Aufnahmen liegen bei ElevenLabs (Flow c5q6AC5VKfNfnAimdLqs, Knoten biWC32NTL9SV5ywnlUuC) und müssen noch
 * geladen werden; danach die Zeiten in ZEILEN aus den Sprechpausen neu messen.
 */
const ZEILEN: [number, number, string][] = [[0, 1.6, "site.ah.z1"], [1.6, 4.8, "site.ah.z2"], [4.8, 7.1, "site.ah.z3"], [7.1, 8.5, "site.ah.z4"], [8.5, 11, "site.ah.z5"]];

/**
 * `kopf`: nur die Kugel als Taste, für den Kopf der KI-Seite. Der Kopf zeigt die laufende Zeile selbst an und
 * bekommt sie über `onLauf` (Stefan, 23.12.2026: kein zweiter Aven-Abschnitt mehr auf der Seite).
 */
export default function AvenHoeren({ gross = false, kopf = false, onLauf }: { gross?: boolean; kopf?: boolean; onLauf?: (zeile: string, an: boolean) => void }) {
  const { t } = useT();
  const a = useRef<HTMLAudioElement>(null);
  const [an, setAn] = useState(false);
  const [z, setZ] = useState("");

  useEffect(() => {
    const el = a.current;
    if (!el) return;
    const lauf = () => setZ(ZEILEN.find(([von, bis]) => el.currentTime >= von && el.currentTime < bis)?.[2] ?? "");
    const aus = () => setAn(false);
    const ende = () => { setAn(false); setZ(""); };
    el.addEventListener("timeupdate", lauf); el.addEventListener("ended", ende); el.addEventListener("pause", aus);
    return () => { el.removeEventListener("timeupdate", lauf); el.removeEventListener("ended", ende); el.removeEventListener("pause", aus); };
  }, []);

  useEffect(() => { onLauf?.(z, an); }, [z, an, onLauf]);

  const klick = () => {
    const el = a.current;
    if (!el) return;
    if (an) { el.pause(); return; }
    if (el.ended) el.currentTime = 0;
    el.play().then(() => setAn(true)).catch(() => setAn(false));
  };

  const Kugel = (
    <button type="button" className={`ah-kugel ${an ? "is-an" : ""}`} aria-pressed={an} aria-label={t(an ? "site.ah.aus" : "site.ah.an")} onClick={klick}>
      <span className="ah-iris"><Iris state={an ? "generating" : "idle"} size={gross ? 148 : kopf ? 132 : 112} tone="blau" /></span>
      <span className="ah-zeichen" aria-hidden>
        {an
          ? <svg width="16" height="16" viewBox="0 0 14 14" fill="currentColor"><rect x="2.5" y="2" width="3.2" height="10" rx="1" /><rect x="8.3" y="2" width="3.2" height="10" rx="1" /></svg>
          : <svg width="16" height="16" viewBox="0 0 14 14" fill="currentColor"><path d="M4 2.2v9.6a.6.6 0 0 0 .92.5l7.3-4.8a.6.6 0 0 0 0-1L4.92 1.7A.6.6 0 0 0 4 2.2z" /></svg>}
      </span>
    </button>
  );
  /* eslint-disable-next-line jsx-a11y/media-has-caption */
  const Ton = <audio ref={a} src="/media/aven/aven-hallo.mp3" preload="none" />;

  if (kopf) return <span className={`kx-kugel ah-kopf ${an ? "is-an" : ""}`}>{Ton}{Kugel}</span>;
  if (!gross)
    return (
      <div className={`ah ${an ? "is-an" : ""}`}>
        {Ton}
        {Kugel}
        <p key={an ? z || "an" : "ruhe"} className="ah-z" aria-live="polite">{an && z ? t(z) : t("site.ah.an")}</p>
      </div>
    );
  return (
    <section className={`ah-gross ${an ? "is-an" : ""}`} aria-label={t("site.ah.an")}>
      {Ton}
      <i className="ah-raster" aria-hidden />
      {Kugel}
      <p key={z || "ruhe"} className="ah-satz" aria-live="polite">{t(z || "site.ah.z1")}</p>
      <small>{t(an ? "site.ah.hinweis" : "site.ah.an")}</small>
    </section>
  );
}
