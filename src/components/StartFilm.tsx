"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Startseite 2 (Test, 16.12.2026): großer Film-Container ohne Kopf, darin unten
 * mittig eine Liquid-Glass-Leiste: Play/Pause (Symbol wechselt), Timer und die
 * vier Video-Tabs. Nur das Konnektoren-Video ist echt, die anderen Platzhalter.
 */
const VIDS = [
  { id: 1, dur: 18, real: "/media/hero/konnektoren", poster: "/media/hero/konnektoren-poster.jpg?v=5" },
  { id: 2, dur: 24, shot: "/screens/kalender.png" },
  { id: 3, dur: 20, shot: "/screens/heute.png" },
  { id: 4, dur: 22, shot: "/screens/aufgaben.png" },
] as const;
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function StartFilm() {
  const { t } = useT();
  const box = useRef<HTMLDivElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const [sel, setSel] = useState(0);
  const [play, setPlay] = useState(true);
  const [sicht, setSicht] = useState(true);
  const [zeit, setZeit] = useState(0);
  const cur = VIDS[sel];
  const dur = cur.dur;
  const echt = "real" in cur;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSicht(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const weiter = () => { setSel((i) => (i + 1) % VIDS.length); setZeit(0); };
  const wahl = (i: number) => { setSel(i); setZeit(0); setPlay(true); };

  useEffect(() => {
    if (echt || !play || !sicht) return;
    const id = window.setInterval(() => {
      setZeit((z) => {
        if (z + 0.1 >= dur) { window.setTimeout(weiter, 0); return dur; }
        return z + 0.1;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [sel, play, sicht, echt, dur]);

  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    if (play && sicht) void v.play().catch(() => undefined);
    else v.pause();
  }, [play, sicht, sel]);

  const p = Math.min(1, zeit / dur);

  return (
    <div ref={box} className="sf" onClick={(e) => { if (!(e.target as HTMLElement).closest(".sf-glass")) setPlay((x) => !x); }}>
      <div className="sf-media" key={cur.id}>
        {"real" in cur ? (
          <video ref={vid} poster={cur.poster} autoPlay muted playsInline preload="auto"
            onTimeUpdate={(e) => setZeit(e.currentTarget.currentTime)} onEnded={weiter}>
            <source src={`${cur.real}.webm?v=6`} type="video/webm" />
            <source src={`${cur.real}.mp4?v=6`} type="video/mp4" />
          </video>
        ) : (
          <div className="sf-ph">
            <img src={cur.shot} alt="" draggable={false} />
            <span className="sf-soon">{t("site.vid.soon")}</span>
          </div>
        )}
      </div>
      <div className="sf-shade" aria-hidden />
      <div className="sf-glass" role="tablist">
        <button type="button" className="sf-play" onClick={() => setPlay((x) => !x)} aria-label={play ? "Pause" : "Play"}>
          {play
            ? <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="6" y="5" width="4.2" height="14" rx="1.3" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.3" /></svg>
            : <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>}
        </button>
        <span className="sf-time">{fmt(zeit)}<i> / {fmt(dur)}</i></span>
        <span className="sf-tabs">
          {VIDS.map((v, i) => (
            <button key={v.id} type="button" role="tab" aria-selected={i === sel} className={`sf-tab${i === sel ? " is-on" : ""}`} onClick={() => wahl(i)}>
              {t(`site.vid.${v.id}.tab`)}
              {i === sel && <span className="sf-bar"><b style={{ transform: `scaleX(${p})` }} /></span>}
            </button>
          ))}
        </span>
      </div>
    </div>
  );
}
