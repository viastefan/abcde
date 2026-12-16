"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Video-Reihe (Stefan, 16.12.2026): links oben die Überschrift, darüber die Bühne mit dem
 * gewählten Video, darunter vier dezente Karten als Auswahl. Der Timer läuft ab, danach
 * folgt das nächste. Nur das Konnektoren-Video ist echt, die anderen sind Platzhalter.
 */
const VIDS = [
  { id: 1, dur: 18, real: "/media/hero/konnektoren", poster: "/media/hero/konnektoren-poster.jpg?v=5" },
  { id: 2, dur: 24, shot: "/screens/kalender.png" },
  { id: 3, dur: 20, shot: "/screens/heute.png" },
  { id: 4, dur: 22, shot: "/screens/aufgaben.png" },
] as const;

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function VideoReihe() {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const [sel, setSel] = useState(0);
  const [play, setPlay] = useState(true);
  const [sicht, setSicht] = useState(false);
  const [zeit, setZeit] = useState(0);
  const cur = VIDS[sel];
  const dur = cur.dur;
  const echt = "real" in cur;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSicht(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const weiter = () => { setSel((i) => (i + 1) % VIDS.length); setZeit(0); };
  const wahl = (i: number) => { setSel(i); setZeit(0); setPlay(true); };

  // Platzhalter: Timer läuft selbst
  useEffect(() => {
    if (echt || !play || !sicht) return;
    const id = window.setInterval(() => {
      setZeit((z) => {
        if (z + 0.1 >= dur) { window.setTimeout(weiter, 0); return dur; }
        return z + 0.1;
      });
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, play, sicht, echt, dur]);

  // Echtes Video folgt Play/Pause und Sichtbarkeit
  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    if (play && sicht) void v.play().catch(() => undefined);
    else v.pause();
  }, [play, sicht, sel]);

  const p = Math.min(1, zeit / dur);

  return (
    <section ref={box} className="vr" aria-label={t("site.vid.h2a")}>
      <h2 className="vr-h">{t("site.vid.h2a")}<span>{t("site.vid.h2b")}</span></h2>

      <div className="vr-stage">
        <div className="vr-media" key={cur.id}>
          {"real" in cur ? (
            <video ref={vid} poster={cur.poster} muted playsInline preload="metadata"
              onTimeUpdate={(e) => setZeit(e.currentTarget.currentTime)} onEnded={weiter}>
              <source src={`${cur.real}.webm?v=6`} type="video/webm" />
              <source src={`${cur.real}.mp4?v=6`} type="video/mp4" />
            </video>
          ) : (
            <div className="vr-ph">
              <img src={cur.shot} alt="" draggable={false} />
              <span className="vr-soon">{t("site.vid.soon")}</span>
            </div>
          )}
        </div>
        <div className="vr-ctl">
          <button type="button" className="vr-play" onClick={() => setPlay((x) => !x)} aria-label={play ? "Pause" : "Play"}>
            {play
              ? <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="6" y="5" width="4.2" height="14" rx="1.2" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.2" /></svg>
              : <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>}
          </button>
          <span className="vr-time">{fmt(zeit)} <i>/ {fmt(dur)}</i></span>
        </div>
        <div className="vr-bar" aria-hidden><b style={{ transform: `scaleX(${p})` }} /></div>
      </div>

      <div className="vr-tabs" role="tablist">
        {VIDS.map((v, i) => (
          <button key={v.id} type="button" role="tab" aria-selected={i === sel} className={`vr-card${i === sel ? " is-on" : ""}`} onClick={() => wahl(i)}>
            <span className="vr-thumb">
              <img src={"poster" in v ? v.poster : v.shot} alt="" loading="lazy" draggable={false} />
              <span className="vr-dur">{fmt(v.dur)}</span>
              {i === sel && <span className="vr-tbar"><b style={{ transform: `scaleX(${p})` }} /></span>}
            </span>
            <strong>{t(`site.vid.${v.id}.h`)}</strong>
            <span className="vr-t">{t(`site.vid.${v.id}.t`)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
