"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import NelloSeide from "./NelloSeide";
import s from "./abschnitte.module.css";

/** Nello zum Anhören: die Seidenkugel schaut über den Rand des Kastens, ein Klick spielt seine Begrüßung (wie AvenHoeren auf der alten Startseite). */
export default function NelloHoeren({ size = 136, satz, dauer = 0 }: { size?: number; /** wechselt mit jedem Satz daneben, Nello spricht dann `dauer` Millisekunden mit */ satz?: number; dauer?: number }) {
  const { t } = useT();
  const ton = useRef<HTMLAudioElement>(null);
  const [an, setAn] = useState(false), [rede, setRede] = useState<number>();
  useEffect(() => {
    const el = ton.current!, aus = () => { setAn(false); setRede((x) => (x ?? 0) + 1); };
    el.addEventListener("ended", aus); el.addEventListener("pause", aus);
    return () => { el.removeEventListener("ended", aus); el.removeEventListener("pause", aus); };
  }, []);
  const klick = () => {
    const el = ton.current!;
    if (an) { el.pause(); return; }
    if (el.ended) el.currentTime = 0;
    el.play().then(() => { setAn(true); setRede((x) => (x ?? 0) + 1); }).catch(() => setAn(false));
  };
  return (
    <button type="button" className={s.hoeren} aria-pressed={an} aria-label={t(an ? "site.ah.aus" : "site.ah.an")} onClick={klick}>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={ton} src="/media/aven/nello-hallo.mp3" preload="none" />
      <NelloSeide size={size} ruhe={0.62} rede={rede === undefined && satz === undefined ? undefined : (rede ?? 0) * 1000 + (satz ?? 0)} dauer={an ? 60_000 : dauer} />
      <span aria-hidden><svg width="16" height="16" viewBox="0 0 14 14" fill="currentColor">{an ? <><rect x="2.5" y="2" width="3.2" height="10" rx="1" /><rect x="8.3" y="2" width="3.2" height="10" rx="1" /></> : <path d="M4 2.2v9.6a.6.6 0 0 0 .92.5l7.3-4.8a.6.6 0 0 0 0-1L4.92 1.7A.6.6 0 0 0 4 2.2z" />}</svg></span>
    </button>
  );
}
