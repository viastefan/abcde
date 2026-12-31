"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import type { Wer } from "@/lib/nello3d";
import { NelloFigur } from "./NelloFigur";
import NelloSeide from "./NelloSeide";
import s from "./nello.module.css";

const GRUSS = 2600;

/**
 * Nello über dem ersten Kasten, rechts von ihm die blaue Welle halb hinter dem Kasten. Auf der KI-Seite steht er frei, die Welle groß dahinter.
 * Kommt er ins Bild, winkt er einmal. Ein Tipp auf ihn spielt seine Begrüßung; solange er redet, steigt die Welle auf und atmet im Takt.
 */
export default function NelloHoeren({ frei, satz, dauer = 0, wer, danach }: { /** Kostüm und das nächste danach (KI-Seite) */ wer?: Wer; danach?: Wer; /** ganze Figur mit kleiner Taste statt hinter dem Kasten */ frei?: boolean; /** wechselt mit jedem Satz daneben, Nello spricht dann `dauer` Millisekunden mit */ satz?: number; dauer?: number }) {
  const { t } = useT();
  const ton = useRef<HTMLAudioElement>(null), platz = useRef<HTMLButtonElement>(null);
  const [an, setAn] = useState(false), [rede, setRede] = useState<number>(), [gruesst, setGruesst] = useState(false), [redet, setRedet] = useState(false);
  useEffect(() => {
    const el = ton.current!, aus = () => { setAn(false); setRede((x) => (x ?? 0) + 1); };
    el.addEventListener("ended", aus); el.addEventListener("pause", aus);
    return () => { el.removeEventListener("ended", aus); el.removeEventListener("pause", aus); };
  }, []);
  useEffect(() => {
    let uhr = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect(); uhr = window.setTimeout(() => { setGruesst(true); uhr = window.setTimeout(() => setGruesst(false), GRUSS); }, 350);
    }, { threshold: 0.7 });
    io.observe(platz.current!);
    return () => { io.disconnect(); window.clearTimeout(uhr); };
  }, []);
  useEffect(() => { // auf der KI-Seite spricht er jeden Satz mit
    if (satz === undefined || !dauer) return;
    setRedet(true); const uhr = window.setTimeout(() => setRedet(false), dauer);
    return () => window.clearTimeout(uhr);
  }, [satz, dauer]);
  const klick = () => {
    const el = ton.current!;
    if (an) { el.pause(); return; }
    if (el.ended) el.currentTime = 0;
    el.play().then(() => { setAn(true); setRede((x) => (x ?? 0) + 1); }).catch(() => setAn(false));
  };
  const spricht = an || gruesst || redet;
  return (
    <button ref={platz} type="button" className={s.platz} data-frei={frei || undefined} data-spricht={spricht || undefined} aria-pressed={an} aria-label={t(an ? "site.ah.aus" : "site.ah.an")} onClick={klick}>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={ton} src="/media/aven/nello-hallo.mp3" preload="none" />
      <span className={s.welle} aria-hidden><NelloSeide size={frei ? 600 : 200} rede={(rede ?? 0) * 1000 + (satz ?? 0) * 2 + (gruesst ? 1 : 0)} dauer={an ? 60_000 : gruesst ? GRUSS : redet ? dauer : 0} /></span>
      <NelloFigur winkt={gruesst} raum={{ redet: an || redet, satz, wandert: frei, wer, danach }} />
      {frei && <span className={s.taste} aria-hidden><svg viewBox="0 0 14 14" fill="currentColor">{an ? <><rect x="2.5" y="2" width="3.2" height="10" rx="1" /><rect x="8.3" y="2" width="3.2" height="10" rx="1" /></> : <path d="M4 2.2v9.6a.6.6 0 0 0 .92.5l7.3-4.8a.6.6 0 0 0 0-1L4.92 1.7A.6.6 0 0 0 4 2.2z" />}</svg></span>}
    </button>
  );
}
