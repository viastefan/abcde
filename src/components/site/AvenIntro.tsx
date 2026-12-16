"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Iris, { type IrisState, type IrisTone } from "@/components/Iris";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import { useT } from "@/lib/i18n/client";

/**
 * Aven, die KI von Schifta (Stefan, 16.12.2026): ein kleiner Slider wie bei "Ein Tag mit Schifta".
 * Drei Schritte mit je eigener Iris (Hört zu, Denkt nach, Fertig), dazu zwei Container:
 * Konnektoren mit den echten Logos und "Sicher mit Schifta". Text immer linksbündig, kein Kasten
 * hinter den Szenen. Alle Texte kommen aus vorhandenen Schlüsseln.
 */
const KI: { id: BrandId; name: string }[] = [
  { id: "claude", name: "Claude" },
  { id: "openai", name: "ChatGPT" },
  { id: "meta", name: "Muse" },
  { id: "cursor", name: "Cursor" },
  { id: "gemini", name: "Gemini" },
];
const IRIS: { state: IrisState; tone: IrisTone; size: number; mood: string }[] = [
  { state: "listening", tone: "grau", size: 112, mood: "hoert" },
  { state: "reasoning", tone: "blau", size: 128, mood: "denkt" },
  { state: "complete", tone: "violett", size: 104, mood: "fertig" },
];

const Haken = () => (
  <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>
);

export default function AvenIntro() {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const [sicht, setSicht] = useState(false);
  const [akt, setAkt] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setSicht(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Welche Karte vorne steht: nächste Karte zur linken Kante der Leiste (am Ende immer die letzte).
  const lesen = useCallback(() => {
    raf.current = 0;
    const tr = track.current;
    if (!tr) return;
    const karten = Array.from(tr.children) as HTMLElement[];
    const pad = parseFloat(getComputedStyle(tr).paddingLeft) || 0;
    if (tr.scrollLeft >= tr.scrollWidth - tr.clientWidth - 4) { setAkt(karten.length - 1); return; }
    let best = 0, d = Infinity;
    karten.forEach((k, i) => { const x = Math.abs(k.offsetLeft - pad - tr.scrollLeft); if (x < d) { d = x; best = i; } });
    setAkt(best);
  }, []);
  const onScroll = () => { if (!raf.current) raf.current = requestAnimationFrame(lesen); };
  useEffect(() => () => { if (raf.current) cancelAnimationFrame(raf.current); }, []);

  const wahl = (i: number) => {
    const tr = track.current;
    const k = tr?.children[i] as HTMLElement | undefined;
    if (!tr || !k) return;
    const pad = parseFloat(getComputedStyle(tr).paddingLeft) || 0;
    tr.scrollTo({ left: k.offsetLeft - pad, behavior: "smooth" });
  };

  const kopf = (i: number) => (
    <>
      <h3 className="avs-t">{t(`site.aven.a${i + 1}t`)}</h3>
      <p className="avs-d">{t(`site.aven.a${i + 1}p`)}</p>
    </>
  );

  const iris = (i: number, act: boolean) => {
    const c = IRIS[i];
    return (
      <div className={`avs-irw avs-irw-${i + 1}`}>
        <span className="avs-iris">
          {i === 0 && <><i className="avs-ring" /><i className="avs-ring" /><i className="avs-ring" /></>}
          {i === 1 && <span className="avs-orbit"><i /><i /><i /></span>}
          {i === 2 && <><i className="avs-ring avs-ring-1" /><span className="avs-badge"><Haken /></span></>}
          <Iris state={sicht && act ? c.state : "idle"} size={c.size} tone={c.tone} />
        </span>
        <span className="avs-mood">{t(`site.iris.m.${c.mood}`)}</span>
      </div>
    );
  };

  return (
    <section ref={box} className={`av${sicht ? " is-sicht" : ""}`} aria-label={t("site.aven.h1")}>
      <div className="av-in">
        <h2 className="av-h">{t("site.aven.h1")} <span>{t("site.aven.h2")}</span></h2>

      </div>

      <div className="avs-track" ref={track} onScroll={onScroll}>
            {/* 1 Zuhören */}
            <div className={`avs-sl${akt === 0 ? " is-act" : ""}`}>
              <div className="avs-tx">{kopf(0)}</div>
              <div className="avs-vis avs-chat" aria-hidden>
                <div className="avs-c avs-me"><span className="avs-mic"><i /><i /><i /></span><span>{t("site.aven.s.q")}</span></div>
                <div className="avs-c avs-ai">
                  <Iris state={sicht && akt === 0 ? "listening" : "idle"} size={30} tone="grau" />
                  <span className="avs-dots3"><i /><i /><i /></span>
                  <span className="avs-rep">{t("site.aven.s.r")}</span>
                </div>
              </div>
            </div>
            {/* 2 Mitdenken */}
            <div className={`avs-sl${akt === 1 ? " is-act" : ""}`}>
              <div className="avs-tx">{kopf(1)}</div>
              <div className="avs-vis" aria-hidden>
                <div className="avs-c avs-hd"><Iris state={sicht && akt === 1 ? "reasoning" : "idle"} size={30} tone="blau" /><b>{t("site.aven.s.chk")}</b><span className="avs-spin" /></div>
                <ul className="avs-s2">
                  {["c1", "c2", "c3"].map((c, n) => (
                    <li key={c} style={{ ["--n" as string]: n }}><span><Haken /></span>{t(`site.aven.s.${c}`)}</li>
                  ))}
                </ul>
              </div>
            </div>
            {/* 3 Bestätigen */}
            <div className={`avs-sl${akt === 2 ? " is-act" : ""}`}>
              <div className="avs-tx">{kopf(2)}</div>
              <div className="avs-vis" aria-hidden>
                <div className="avs-s3">
                  <div className="avs-plan"><Iris state="idle" size={34} tone="violett" /><span className="avs-pl-t"><b>{t("site.aven.s.pl")}</b><span>{t("site.aven.s.pl2")}</span></span></div>
                  <span className="avs-btn"><em>{t("site.aven.s.ok")}</em><em><Haken />{t("site.aven.s.done")}</em></span>
                </div>
              </div>
            </div>
            {/* 4 Konnektoren */}
            <div className={`avs-sl avs-sl-k${akt === 3 ? " is-act" : ""}`}>
              <div className="avs-tx">
                <h3 className="avs-t">{t("site.aven.a4t")}</h3>
                <p className="avs-d">{t("site.aven.a4p")}</p>
              </div>
              <ul className="avs-logos">
                {KI.map((k, n) => (
                  <li key={k.id} style={{ ["--n" as string]: n }}><BrandLogo id={k.id} size={26} label={k.name} /><span>{k.name}</span></li>
                ))}
              </ul>
            </div>
            {/* 5 Sicher */}
            <div className={`avs-sl avs-sl-s${akt === 4 ? " is-act" : ""}`}>
              <div className="avs-tx">
                <h3 className="avs-t">{t("site.aven.a5t")}</h3>
                <p className="avs-d">{t("site.aven.a5p")}</p>
              </div>
              <ul className="avs-sec">
                {[1, 2, 3, 4].map((n) => (
                  <li key={n} style={{ ["--n" as string]: n - 1 }}><b>{t(`site.sec.c${n}.h`)}</b><span>{t(`site.sec.c${n}.p`)}</span></li>
                ))}
              </ul>
            </div>
      </div>
      <div className="avs-dots" role="tablist" aria-label={t("site.aven.h1")}>
        {[0, 1, 2, 3, 4].map((i) => (
          <button key={i} type="button" role="tab" aria-selected={i === akt} aria-label={t(`site.aven.tab${i + 1}`)} className={i === akt ? "is-on" : ""} onClick={() => wahl(i)} />
        ))}
      </div>
      <div className="sl-nav" aria-hidden={false}>
        <button type="button" className="sl-nav-b" aria-label="Zurück" disabled={akt === 0} onClick={() => wahl(Math.max(0, akt - 1))}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7"/></svg></button>
        <button type="button" className="sl-nav-b" aria-label="Weiter" disabled={akt === 4} onClick={() => wahl(Math.min(4, akt + 1))}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7"/></svg></button>
      </div>
    </section>
  );
}
