"use client";

import { APPSTORE_URL } from "@/lib/stores";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

// Vor dem ersten Bild messen (im Browser), damit am Handy nicht erst die Rechner-Ansicht aufblitzt.
const useVorBild = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** Läuft beim ersten Laden noch vor dem ersten Bild: am Handy gleich die Handy-Ansicht (Stefan, 23.12.2026, kein Wackler). */
const TEL_SOFORT = `if(matchMedia("(max-width: 860px)").matches)document.currentScript.parentElement.classList.add("is-tel")`;
import { useT } from "@/lib/i18n/client";
import { useInView } from "./useInView";
import Iphone from "./Iphone";

/**
 * Bühne unter dem Hero (Stefan, 21.12.2026): oben Reiter, darunter ein echtes Foto als Fläche und
 * davor das App-Fenster. Der erste Reiter spielt die echte App als Film, die anderen zeigen
 * echte App-Ansichten. Die Reiter wechseln von selbst, ein Klick wählt direkt.
 */
const B = "/media/buehne/";
const TABS = [
  { k: "schicht", video: true },
  { k: "plan", img: `${B}plan.webp?v=3` },
  { k: "team", img: `${B}team.webp?v=3` },
  { k: "objekte", img: `${B}objekte.webp?v=3` },
]as const;
// Handy-Ansicht je Reiter (Stefan, 22.12.2026): am iPhone zeigt die Bühne die App am Handy, per Umschalter beides.
// Sprecher zum ersten Film (Stefan, 22.12.2026): Ton auf Wunsch, dazu kleine Untertitel ohne Kasten.
const UT: [number, number, string][] = [[0, 2.6, "site.hb.ut1"], [2.7, 4.95, "site.hb.ut2"], [5, 7.55, "site.hb.ut3"], [7.6, 10.6, "site.hb.ut4"]];
const H = "/media/handy/";
const HANDY = [`${H}heute.webp?v=3`, `${H}plan.webp?v=3`, `${H}team.webp?v=3`, `${H}objekte.webp?v=3`];

export default function HeroBuehne() {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLElement>(0.2);
  const vid = useRef<HTMLVideoElement>(null);
  const [i, setI] = useState(0);
  const [hand, setHand] = useState(false);
  const [tel, setTel] = useState(false);
  const [ton, setTon] = useState(false);
  const [ut, setUt] = useState("");
  const aud = useRef<HTMLAudioElement>(null);
  useVorBild(() => { if (window.matchMedia("(max-width: 860px)").matches) setTel(true); }, []);

  // Film läuft nur, wenn sein Reiter aktiv und die Bühne zu sehen ist.
  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    if (i === 0 && visible && !tel) { v.currentTime = 0; v.play().catch(() => {}); }
    else v.pause();
  }, [i, visible, tel]);

  // Ton läuft nur zum ersten Film am Rechner und bleibt am Film ausgerichtet.
  const mitTon = ton && i === 0 && !tel && visible;
  useEffect(() => {
    const a = aud.current, v = vid.current;
    if (!a || !v) return;
    if (!mitTon) { a.pause(); setUt(""); return; }
    const gleich = () => { if (Math.abs(a.currentTime - v.currentTime) > 0.35) a.currentTime = Math.min(v.currentTime, a.duration || 99); };
    const lauf = () => { gleich(); const z = UT.find(([von, bis]) => v.currentTime >= von && v.currentTime < bis); setUt(z ? z[2] : ""); };
    a.currentTime = v.currentTime; a.play().catch(() => setTon(false));
    v.addEventListener("timeupdate", lauf);
    return () => { v.removeEventListener("timeupdate", lauf); a.pause(); };
  }, [mitTon]);

  // Standbilder wechseln nach 5 s weiter, solange niemand selbst gewählt hat.
  useEffect(() => {
    if (!visible || hand || (i === 0 && !tel)) return;
    const id = window.setTimeout(() => setI((n) => (n + 1) % TABS.length), 5000);
    return () => window.clearTimeout(id);
  }, [i, visible, hand, tel]);

  return (
    <section ref={ref} className="hbn" aria-label={t("site.hb.aria")}>
      <div className="hbn-tabs" role="tablist">
        {TABS.map((x, n) => (
          <button key={x.k} type="button" role="tab" aria-selected={n === i} className={n === i ? "is-on" : ""} onClick={() => { setHand(true); setI(n); }}>
            {t(`site.hb.${x.k}`)}
            {n === i && visible && <i key={`${i}${hand}${tel}`} className="hbn-lauf" style={{ animationDuration: n === 0 && !tel ? "10.7s" : "5s", animationIterationCount: hand ? "infinite" : 1 }} aria-hidden />}
          </button>
        ))}
      </div>
      <a className="hbn-app" href={APPSTORE_URL} aria-label={t("site.stores.apple.b")} title={t("site.stores.apple.b")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="is-hell" src="/icons/fav-app-192.png" alt="" width={36} height={36} draggable={false} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="is-dunkel" src="/icons/apple-touch-icon.png" alt="" width={36} height={36} draggable={false} />
      </a>
      <div className="hbn-ger" role="group" aria-label={t("site.hb.geraet")}>
        <button type="button" className={tel ? "" : "is-on"} aria-pressed={!tel} aria-label={t("site.hb.desktop")} title={t("site.hb.desktop")} onClick={() => setTel(false)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>
        </button>
        <button type="button" className={tel ? "is-on" : ""} aria-pressed={tel} aria-label={t("site.hb.handy")} title={t("site.hb.handy")} onClick={() => setTel(true)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>
        </button>
      </div>
      <div className={`hbn-stage ${tel ? "is-tel" : ""}`} suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: TEL_SOFORT }} />
        <i className="hbn-bg mu mu-himmel is-on" aria-hidden />
        {/* Die Handys stehen immer im Baum (Bilder laden erst, wenn sie zu sehen sind): so passt schon das erste Bild. */}
        <div className="hbn-tel">
          {HANDY.map((src, n) => <Iphone key={src} src={src} className={n === i ? "is-on" : ""} />)}
        </div>
        <div className="hbn-win">
          <video
            ref={vid}
            className={i === 0 ? "is-on" : ""}
            muted
            playsInline
            preload="metadata"
            poster={`${B}schicht-poster.webp?v=4`}
            onEnded={() => { if (!hand) setI(1); else vid.current?.play().catch(() => {}); }}
            aria-label={t("site.hb.schicht")}
          >
            <source src={`${B}schicht-m.mp4?v=4`} type="video/mp4" media="(max-width: 860px)" />
            <source src={`${B}schicht.mp4?v=4`} type="video/mp4" />
          </video>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio ref={aud} src={`${B}schicht-ton.mp3?v=2`} preload="none" />
          {TABS.map((x, n) => ("img" in x ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={x.k} className={n === i ? "is-on" : ""} src={x.img} alt={t(`site.hb.${x.k}`)} loading="lazy" draggable={false} />
          ) : null))}
        </div>
        {i === 0 && !tel && (
          <button type="button" className={`hbn-ton ${ton ? "is-on" : ""}`} aria-pressed={ton} aria-label={t(ton ? "site.hb.tonAus" : "site.hb.tonAn")} title={t(ton ? "site.hb.tonAus" : "site.hb.tonAn")} onClick={() => { setHand(true); setTon((x) => !x); }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z" />
              {ton ? <><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18 6.5a7.5 7.5 0 0 1 0 11" /></> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
            </svg>
            <span>{t(ton ? "site.hb.tonAus" : "site.hb.tonAn")}</span>
          </button>
        )}
        {mitTon && ut && <p key={ut} className="hbn-ut" aria-live="polite">{t(ut)}</p>}
      </div>
    </section>
  );
}
