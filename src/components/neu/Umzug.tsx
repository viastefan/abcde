"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { SFlach } from "@/components/Logo";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import { Haken } from "./Szenen";
import g from "./seite.module.css";
import s from "./buehnen.module.css";

/** Umzug (Stefan, 31.12.2026): links die alte Datei, ein Lichtstreifen liest sie Zeile für Zeile, rechts stehen dieselben Einträge in Stundello. Doppelte bleiben zur Entscheidung stehen, genau wie im Import der App. Beispieldaten, kein Upload. */
type Art = "employees" | "sites" | "schedule";
const DATEI: Record<Art, string> = { employees: "mitarbeiter.csv", sites: "objekte.xlsx", schedule: "plan.ics" };
const ZEILEN: Record<Art, [string, string, boolean?][]> = {
  employees: [["Ana Kovač", "ana@beispiel.de"], ["Jonas Weber", "jonas@beispiel.de"], ["Marta Nowak", "marta@beispiel.de"], ["Ana Kovač", "ana@beispiel.de", true], ["Ilir Berisha", "ilir@beispiel.de"]],
  sites: [["Praxis am Stadtpark", "Parkstraße 4"], ["Büro Hafenstraße", "Hafenstraße 12"], ["Kita Sonnenhof", "Am Hang 3"], ["Hotel am Markt", "Marktplatz 1"], ["Büro am Stadtpark", "Parkstraße 9"]],
  schedule: [["Mo 06:00–09:30", "Praxis am Stadtpark"], ["Mo 17:30–20:00", "Kita Sonnenhof"], ["Di 07:00–11:00", "Büro Hafenstraße"], ["Mi 18:00–21:00", "Hotel am Markt"], ["Do 06:00–09:30", "Praxis am Stadtpark"]],
};
const ARTEN = Object.keys(DATEI) as Art[];

export default function Umzug() {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLDivElement>(0.3);
  const [art, setArt] = useState<Art>("employees"), [k, setK] = useState(0), [hand, setHand] = useState(false);
  const zeilen = ZEILEN[art], fertig = k > zeilen.length, doppelt = zeilen.filter((z) => z[2]).length;
  useEffect(() => {
    if (prefersReducedMotion()) { setK(9); return; }
    if (!visible || (fertig && hand)) return;
    const w = setTimeout(() => { if (fertig) { setArt(ARTEN[(ARTEN.indexOf(art) + 1) % 3]); setK(0); } else setK((v) => v + 1); }, k === 0 ? 900 : fertig ? 3400 : 620);
    return () => clearTimeout(w);
  }, [visible, k, art, fertig, hand]);
  return (
    <div ref={ref} className={`${g.buehne} ${s.umzugB}`} data-hoch style={{ "--bild": "url(/media/gemalt/duene.webp)" } as React.CSSProperties}>
      <div className={s.arten} role="radiogroup" aria-label={t("site.wx.import.label")}>{ARTEN.map((a) => <button key={a} type="button" role="radio" aria-checked={a === art} onClick={() => { setHand(true); setArt(a); setK(0); }}>{t(`site.wx.import.${a}`)}</button>)}</div>
      <div className={s.umzug} aria-hidden>
        <div className={s.datei} key={art}>
          <b>{DATEI[art]}</b>
          <div>{zeilen.map(([a, b], i) => <span key={i} data-weg={i < k || undefined}><u>{i + 1}</u><i>{a}</i><i>{b}</i></span>)}{[6, 7].map((i) => <span key={i}><u>{i}</u><i /><i /></span>)}</div>
          <em style={{ "--k": Math.min(k, zeilen.length) } as React.CSSProperties} data-an={(k > 0 && !fertig) || undefined} />
        </div>
        <div className={`${s.fenster} ${s.neuL}`}>
          <header><SFlach /><b>{t(`site.wx.import.${art}`)}</b><small>{Math.min(k, zeilen.length)}/{zeilen.length}</small></header>
          {zeilen.map(([a, b, dup], i) => <div key={`${art}${i}`} data-da={i < k || undefined} data-dup={dup || undefined}><i>{a.slice(0, 1)}</i><span><b>{a}</b><small>{dup ? t("site.wx.import.dup") : b}</small></span><em>{dup ? "?" : <Haken />}</em></div>)}
        </div>
      </div>
      <p className={s.status} role="status">{fertig ? t(doppelt ? "site.wx.import.doneDup" : "site.wx.import.done", { n: zeilen.length - doppelt, d: doppelt }) : t("site.wx.import.note")}</p>
    </div>
  );
}
