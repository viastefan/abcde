"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { prefersReducedMotion, useInView } from "./useInView";
import Spitze from "./Spitze";
import { GARANTIE_TEXT } from "@/lib/garantie-text";
import { useT } from "@/lib/i18n/client";
import { GARANTIE_EUR, euro } from "@/lib/tarif";

/**
 * Wunsch-Garantie als großer Abschnitt (Stefan, 26.12.2026: „muss mehr beworben werden"): links Versprechen und Preis,
 * rechts läuft ein Wunsch von der Eingabe bis „Ist live". Auf Startseite, Preisseite und /garantie.
 */
export const HakenKlein = () => <svg viewBox="0 0 16 16" aria-hidden><path d="M3 8.6l3.3 3.3L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

function Buehne() {
  const { t, lang } = useT();
  const x = GARANTIE_TEXT[lang] ?? GARANTIE_TEXT.de;
  const { ref, visible } = useInView<HTMLDivElement>(0.3);
  const [n, setN] = useState(0);
  const [tipp, setTipp] = useState(0);
  const [schritt, setSchritt] = useState(0); // 0 schreiben, 1 prüfen, 2 angenommen, 3 bauen, 4 live
  const satz = t(`site.wunsch.${n + 1}.text`);
  useEffect(() => {
    if (prefersReducedMotion()) { setTipp(999); setSchritt(4); return; }
    if (!visible) return;
    let id: number;
    if (tipp < satz.length) id = window.setTimeout(() => setTipp((v) => v + 1), 26);
    else if (schritt < 4) id = window.setTimeout(() => setSchritt((v) => v + 1), [500, 1100, 1000, 1400][schritt]);
    else id = window.setTimeout(() => { setN((v) => (v + 1) % 3); setTipp(0); setSchritt(0); }, 3200);
    return () => window.clearTimeout(id);
  }, [visible, tipp, schritt, satz.length]);
  const stufen = [x.ja, x.bau, x.live];
  return (
    <div className="wg-buehne" ref={ref} aria-hidden>
      <div className="wg-feld">
        <small>{x.feld}</small>
        <p>{satz.slice(0, tipp)}{schritt === 0 && <i />}<span>{satz.slice(tipp)}</span></p>
      </div>
      <div className={`wg-stand${schritt > 0 ? " ist-da" : ""}`}>
        <b className={schritt > 1 ? "ist-ja" : ""}>{schritt > 1 && <HakenKlein />}{schritt > 1 ? stufen[schritt - 2] : x.prueft}</b>
        <div className="wg-weg">{stufen.map((s, i) => <i key={s} className={schritt >= i + 2 ? "ist-an" : ""} />)}</div>
      </div>
      <div className={`wg-neu${schritt > 3 ? " ist-da" : ""}`}>
        <span className="wg-app" />
        <span><small>{x.frei}</small><b>{t(`site.wunsch.${n + 1}.card`)}</b></span>
      </div>
    </div>
  );
}

export default function WunschGarantie({ art = "start" }: { art?: "start" | "preise" | "seite" }) {
  const { lang } = useT();
  const x = GARANTIE_TEXT[lang] ?? GARANTIE_TEXT.de;
  const H = art === "seite" ? "h1" : "h2";
  return (
    <section className={`wg wg-${art}`} id="garantie">
      <div className="wg-tx">
        <p className="wg-name">{x.name}</p>
        <H>{x.h}</H>
        <p className="wg-p">{x.p}</p>
        <ul>{x.plus.map((l) => <li key={l}><HakenKlein /><span>{l}</span></li>)}</ul>
        <p className="wg-preis"><b>{euro(GARANTIE_EUR)}</b><span>{x.einmal}<br />{x.rund}</span></p>
        <div className="wg-acts">
          <Link href="/register?von=garantie" className="wg-los">{x.knopf}</Link>
          {art !== "seite" && <Link href="/garantie" className="wg-mehr">{x.mehr}<Spitze /></Link>}
        </div>
      </div>
      <Buehne />
    </section>
  );
}
