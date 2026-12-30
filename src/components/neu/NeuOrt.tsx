"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CONSENT_CHANGED_EVENT, readConsent } from "@/lib/consent";
import { useT } from "@/lib/i18n/client";
import GlasNadel from "./GlasNadel";
import s from "./streifen.module.css";

type KW = { SchiftaMap?: (el: HTMLElement, onPick: (id: string) => void) => { update: (d: unknown) => void; destroy: () => void } };

/** Echte Google-Karte (dieselbe wie auf der alten Startseite, SiteBento). Mit Cookie-Zustimmung lädt sie von selbst, sobald man in die Nähe kommt, sonst erst nach Klick: vorher verbindet sich nichts mit Google. `children`: der gezeichnete Plan, bis die Karte steht. Darüber läuft die Szene aus der App. */
export default function NeuOrt({ children }: { children: ReactNode }) {
  const { t } = useT();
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
      {!laeuft && children}
      <div ref={el} className={s.google} />
      {/* Wie in der App: das Gebiet um das Objekt, die Glas-Nadel, und wer ankommt, wird bestätigt. */}
      <div className={s.zone} aria-hidden><i /><u /><GlasNadel /></div>
      {!erlaubt && <button type="button" onClick={() => { setErlaubt(true); setNah(true); }}>{t("site.mp.karte")}</button>}
    </div>
  );
}
