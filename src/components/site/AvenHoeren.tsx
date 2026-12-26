"use client";

import { useEffect, useRef, useState } from "react";
import Iris from "@/components/Iris";
import { useT } from "@/lib/i18n/client";

/**
 * Nello zum Anhören (Stefan, 22.12.2026): Die Nello-Kugel selbst ist die Taste, das Abspiel-Zeichen
 * sitzt in ihrer Mitte, ohne Kasten drumherum. Der gesprochene Satz läuft als Text mit.
 * Klein auf der Startseite, groß (`gross`) auf der KI-Seite.
 * Ton: public/media/aven/nello-hallo.mp3, Stefans eigene Stimme über ElevenLabs (23.12.2026). Im Sprechtext steht
 * „Nello" für das lange a, angezeigt wird „Nello". Die Zeiten in ZEILEN stammen aus den gemessenen Sprechpausen.
 */
const ZEILEN: [number, number, string][] = [[0, 1.7, "site.ah.z1"], [1.7, 4.99, "site.ah.z2"], [4.99, 7.45, "site.ah.z3"], [7.45, 9.04, "site.ah.z4"], [9.04, 11.8, "site.ah.z5"]];

/**
 * `kopf`: nur die Kugel als Taste, für den Kopf der KI-Seite. Der Kopf zeigt die laufende Zeile selbst an und
 * bekommt sie über `onLauf` (Stefan, 23.12.2026: kein zweiter Nello-Abschnitt mehr auf der Seite).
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
      <span className="ah-iris"><Iris state={an ? "generating" : "idle"} size={gross ? 148 : kopf ? 230 : 112} tone="blau" auftakt /></span>
      {!kopf && <span className="ah-zeichen" aria-hidden>
        {an
          ? <svg width="16" height="16" viewBox="0 0 14 14" fill="currentColor"><rect x="2.5" y="2" width="3.2" height="10" rx="1" /><rect x="8.3" y="2" width="3.2" height="10" rx="1" /></svg>
          : <svg width="16" height="16" viewBox="0 0 14 14" fill="currentColor"><path d="M4 2.2v9.6a.6.6 0 0 0 .92.5l7.3-4.8a.6.6 0 0 0 0-1L4.92 1.7A.6.6 0 0 0 4 2.2z" /></svg>}
      </span>}
    </button>
  );
  /* eslint-disable-next-line jsx-a11y/media-has-caption */
  const Ton = <audio ref={a} src="/media/aven/nello-hallo.mp3" preload="none" />;

  if (kopf) return <span className={`kx-kugel ah-kopf ${an ? "is-an" : ""}`}>{Ton}{Kugel}</span>;
  if (!gross)
    return (
      <div className={`ah ${an ? "is-an" : ""}`}>
        {Ton}
        {Kugel}
        <p key={an ? z || "an" : "ruhe"} className="ah-z" aria-live="polite">{an && z ? t(z) : ""}</p>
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
