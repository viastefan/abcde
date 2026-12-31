"use client";

import { useEffect, useRef, useState } from "react";
import { CONSENT_CHANGED_EVENT, readConsent } from "@/lib/consent";
import GlasNadel from "./GlasNadel";
import s from "./streifen.module.css";

type KW = { SchiftaMap?: (el: HTMLElement, onPick: (id: string) => void) => { update: (d: unknown) => void; destroy: () => void } };

/** Karte mit Beispiel wie in der App (Stefan, 31.12.2026: „immer die echte Karte"). Zu sehen ist sofort und ohne Zustimmung eine eigene Karte aus echten Straßendaten (scripts/neu/karte.py, liegt bei uns).
 *  Mit Cookie-Zustimmung legt sich darüber die echte Google-Karte desselben Orts, sobald man in die Nähe kommt; vorher verbindet sich nichts mit Google (so steht es auch im Datenschutz). Darüber läuft die Szene aus der App. */
export default function NeuOrt() {
  const el = useRef<HTMLDivElement>(null);
  const [erlaubt, setErlaubt] = useState(false), [nah, setNah] = useState(false), [laeuft, setLaeuft] = useState(false);
  useEffect(() => {
    const pruefe = () => { if (readConsent()?.statistics) setErlaubt(true); };
    pruefe();
    window.addEventListener(CONSENT_CHANGED_EVENT, pruefe);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNah(true); io.disconnect(); } }, { rootMargin: "400px" });
    io.observe(el.current!.closest("section")!);
    return () => { window.removeEventListener(CONSENT_CHANGED_EVENT, pruefe); io.disconnect(); };
  }, []);
  const echt = erlaubt && nah;
  useEffect(() => {
    if (!echt) return;
    const w = window as unknown as KW;
    let weg = () => {}, aus = false;
    const start = () => { if (aus || !el.current || !w.SchiftaMap) return; const k = w.SchiftaMap(el.current, () => {}); weg = k.destroy; setLaeuft(true); k.update({ lat: 48.5372, lng: 12.152, km: 0.4, dark: false, key: "", initials: "", pins: [] }); };
    if (w.SchiftaMap) start();
    else { const sk = document.createElement("script"); sk.src = "/market-map.js?v=5"; sk.onload = start; document.head.appendChild(sk); }
    return () => { aus = true; weg(); setLaeuft(false); };
  }, [echt]);
  return (
    <div className={s.stadt}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={s.karteBild} src="/media/neu/karte.webp" alt="" width={860} height={700} loading="lazy" decoding="async" draggable={false} />
      <div ref={el} className={s.google} data-an={laeuft || undefined} />
      {!laeuft && <small className={s.quelleKarte}>© OpenStreetMap</small>}
      {/* Wie in der App: das Gebiet um das Objekt, die Glas-Nadel, und wer ankommt, wird bestätigt. */}
      <div className={s.zone} aria-hidden><i /><u /><GlasNadel /></div>
    </div>
  );
}
