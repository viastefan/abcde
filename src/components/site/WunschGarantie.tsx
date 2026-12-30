"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion, useInView } from "./useInView";
import Spitze from "./Spitze";
import { GARANTIE_TEXT } from "@/lib/garantie-text";
import { useT } from "@/lib/i18n/client";
import { GARANTIE_EUR, euro } from "@/lib/tarif";

/**
 * Wunsch-Garantie als großer Abschnitt (Stefan, 26.12.2026: „muss mehr beworben werden", 27.12.2026: „noch geiler darstellen"):
 * links Versprechen, Preis und Tasten, rechts eine gebaute 3D-Szene. Während ein Wunsch getippt, geprüft und gebaut wird,
 * setzt ein Kran die neue Kachel ins Handy. Bildfolge aus scripts/wunsch.py. Auf Startseite, Preisseite und /garantie.
 */
export const HakenKlein = () => <svg viewBox="0 0 16 16" aria-hidden><path d="M3 8.6l3.3 3.3L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

const BILDER = 36;
const PX = 1200;
/** Bis zu diesem Bild läuft der Kran je Schritt: schreiben, prüfen, angenommen, bauen, live. */
const HALT = [2, 8, 15, 28, 35];
const DAUER = [500, 1300, 1200, 2100, 3600];

/** Spielt die Bildfolge weich bis zum Ziel. Lädt erst, wenn der Abschnitt in die Nähe kommt. */
function Kran({ ziel, nah }: { ziel: number; nah: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const im = useRef<HTMLImageElement[]>([]);
  const jetzt = useRef(0);
  const soll = useRef(ziel);
  const gemalt = useRef(-1);
  const weiter = useRef<() => void>(() => {});
  useEffect(() => {
    if (!nah || im.current.length) return;
    let lauf = 0, alt = 0;
    const male = () => {
      const g = cv.current?.getContext("2d");
      let k = Math.round(jetzt.current);
      while (k > 0 && !im.current[k]?.naturalWidth) k--;
      const b = im.current[k];
      if (!g || !b?.naturalWidth || gemalt.current === k) return;
      gemalt.current = k;
      g.clearRect(0, 0, PX, PX);
      g.drawImage(b, 0, 0, PX, PX);
    };
    const bild = (z: number) => {
      const dt = Math.min(64, z - alt || 16); alt = z;
      const weg = soll.current - jetzt.current;
      if (weg < 0) jetzt.current = soll.current;
      else jetzt.current += Math.min(weg, Math.max(0.004, Math.min(0.0125, weg * 0.0035)) * dt);
      male();
      lauf = Math.abs(soll.current - jetzt.current) > 0.01 ? requestAnimationFrame(bild) : 0;
    };
    weiter.current = () => { if (!lauf) { alt = performance.now(); lauf = requestAnimationFrame(bild); } };
    // Am Rechner die scharfe Fassung (1200), am Handy reicht die kleine (800).
    const ort = window.matchMedia("(min-width: 861px)").matches ? "/media/wunsch/gross" : "/media/wunsch";
    im.current = Array.from({ length: BILDER }, (_, i) => {
      const b = new Image();
      b.decoding = "async";
      b.onload = () => { if (i === 0 || i === Math.round(soll.current)) { gemalt.current = -1; weiter.current(); male(); } };
      b.src = `${ort}/w${i}.webp?v=2`;
      return b;
    });
    return () => { cancelAnimationFrame(lauf); im.current = []; };
  }, [nah]);
  useEffect(() => {
    soll.current = ziel;
    if (prefersReducedMotion()) jetzt.current = ziel;
    weiter.current();
  }, [ziel, nah]);
  return <canvas ref={cv} width={PX} height={PX} className="wg-kran" />;
}

function Buehne() {
  const { t, lang } = useT();
  const x = GARANTIE_TEXT[lang] ?? GARANTIE_TEXT.de;
  const { ref, visible } = useInView<HTMLDivElement>(0.3);
  const [nah, setNah] = useState(false);
  const [n, setN] = useState(0);
  const [tipp, setTipp] = useState(0);
  const [schritt, setSchritt] = useState(0); // 0 schreiben, 1 prüfen, 2 angenommen, 3 bauen, 4 live
  const satz = t(`site.wunsch.${n + 1}.text`);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNah(true); o.disconnect(); } }, { rootMargin: "700px 0px" });
    o.observe(el);
    return () => o.disconnect();
  }, [ref]);
  useEffect(() => {
    if (prefersReducedMotion()) { setTipp(999); setSchritt(4); return; }
    if (!visible) return;
    let id: number;
    if (tipp < satz.length) id = window.setTimeout(() => setTipp((v) => v + 1), 26);
    else if (schritt < 4) id = window.setTimeout(() => setSchritt((v) => v + 1), DAUER[schritt]);
    else id = window.setTimeout(() => { setN((v) => (v + 1) % 3); setTipp(0); setSchritt(0); }, DAUER[4]);
    return () => window.clearTimeout(id);
  }, [visible, tipp, schritt, satz.length]);
  const stufen = [x.prueft, x.ja, x.bau, x.live];
  return (
    <div className="wg-szene" ref={ref} aria-hidden>
      <div className="wg-bild">
        <Kran ziel={HALT[schritt]} nah={nah} />
        <p className={`wg-neu${schritt > 3 ? " ist-da" : ""}`}><small>{x.frei}</small><b>{t(`site.wunsch.${n + 1}.card`)}</b></p>
      </div>
      <div className="wg-feld">
        <small>{x.feld}</small>
        <p>{satz.slice(0, tipp)}{schritt === 0 && <i />}<span>{satz.slice(tipp)}</span></p>
        <div className="wg-weg">{stufen.map((s, i) => <i key={s} className={schritt > i ? "ist-an" : ""} />)}</div>
        <div className="wg-stand">{stufen.map((s, i) => <b key={s} className={schritt === i + 1 ? "ist-da" : ""}>{i > 0 && <HakenKlein />}{s}</b>)}</div>
      </div>
    </div>
  );
}

const Z = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const PLUS_BILD = [
  <svg key="a" viewBox="0 0 24 24" aria-hidden {...Z}><path d="M8.2 8.2a3.8 3.8 0 1 0 0 7.6c3.4 0 4.2-7.6 7.6-7.6a3.8 3.8 0 1 1 0 7.6c-3.4 0-4.2-7.6-7.6-7.6z" /></svg>,
  <svg key="b" viewBox="0 0 24 24" aria-hidden {...Z}><path d="M12 3.2l7 2.6v5.4c0 4.4-2.9 7.9-7 9.6-4.1-1.7-7-5.2-7-9.6V5.8z" /><path d="M8.9 11.9l2.2 2.2 4.1-4.4" /></svg>,
  <svg key="c" viewBox="0 0 24 24" aria-hidden {...Z}><path d="M12 19V5M6.5 10.5L12 5l5.5 5.5" /></svg>,
  <svg key="d" viewBox="0 0 24 24" aria-hidden {...Z}><path d="M6 10a6 6 0 0 1 12 0c0 4.6 1.7 5.9 1.7 5.9H4.3S6 14.6 6 10zM10 19.2a2.2 2.2 0 0 0 4 0" /></svg>,
];

export default function WunschGarantie({ art = "start" }: { art?: "start" | "preise" | "seite" }) {
  const { lang } = useT();
  const x = GARANTIE_TEXT[lang] ?? GARANTIE_TEXT.de;
  const H = art === "seite" ? "h1" : "h2";
  const k = x.h.indexOf("? ");
  return (
    <section className={`wg wg-${art}`} id="garantie">
      <div className="wg-tx">
        <p className="wg-name">{x.name}</p>
        {/* Umbruch immer nach dem ersten Satz */}
        <H>{k > 0 ? <><span>{x.h.slice(0, k + 1)}</span> <span>{x.h.slice(k + 2)}</span></> : x.h}</H>
        <p className="wg-p">{x.p}</p>
        <p className="wg-preis"><b>{euro(GARANTIE_EUR)}</b><span>{x.einmal}<br />{x.rund}</span></p>
        <div className="wg-acts">
          <Link prefetch={false} href="/register?von=garantie" className="wg-los">{x.knopf}</Link>
          {art !== "seite" && <Link prefetch={false} href="/garantie" className="wg-mehr">{x.mehr}<Spitze /></Link>}
        </div>
      </div>
      <Buehne />
      <ul className="wg-plus">{x.plus.map((l, i) => <li key={l}>{PLUS_BILD[i]}<span>{l}</span></li>)}</ul>
    </section>
  );
}
