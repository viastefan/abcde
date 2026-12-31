"use client";

import { useEffect, useRef, useState } from "react";
import Iris from "@/components/Iris";
import NelloSeide from "@/components/neu/NelloSeide";
import { useT } from "@/lib/i18n/client";

/**
 * Nello zum Anhören (Stefan, 22.12.2026): Die Nello-Kugel selbst ist die Taste, das Abspiel-Zeichen
 * sitzt in ihrer Mitte, ohne Kasten drumherum. Kein mitlaufender Text (Stefan, 28.12.2026: „Transkript ganz raus").
 * Klein auf der Startseite, groß im Kopf der KI-Seite.
 * Ton: public/media/aven/nello-hallo.mp3, Stefans eigene Stimme über ElevenLabs (23.12.2026).
 */

/** `kopf`: nur die Kugel als Taste, für den Kopf der KI-Seite. */
export default function AvenHoeren({ kopf = false, seide = false, rede, dauer }: { kopf?: boolean; /** Entwurf /neu: Nello aus Seide statt der Glaskugel */ seide?: boolean; /** Entwurf /neu: neuer Satz, Nello spricht `dauer` ms */ rede?: number; dauer?: number }) {
  const { t } = useT();
  const a = useRef<HTMLAudioElement>(null);
  const [an, setAn] = useState(false);

  useEffect(() => {
    const el = a.current;
    if (!el) return;
    const aus = () => setAn(false);
    el.addEventListener("ended", aus); el.addEventListener("pause", aus);
    return () => { el.removeEventListener("ended", aus); el.removeEventListener("pause", aus); };
  }, []);

  const klick = () => {
    const el = a.current;
    if (!el) return;
    if (an) { el.pause(); return; }
    if (el.ended) el.currentTime = 0;
    el.play().then(() => setAn(true)).catch(() => setAn(false));
  };

  const Kugel = (
    <button type="button" className={`ah-kugel ${an ? "is-an" : ""}`} aria-pressed={an} aria-label={t(an ? "site.ah.aus" : "site.ah.an")} onClick={klick}>
      <span className="ah-iris">{seide ? <NelloSeide size={kopf ? 230 : 112} rede={rede} dauer={dauer} /> : <Iris state={an ? "generating" : "idle"} size={kopf ? 230 : 112} tone="blau" auftakt />}</span>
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
  return <div className={`ah ${an ? "is-an" : ""}`}>{Ton}{Kugel}</div>;
}
