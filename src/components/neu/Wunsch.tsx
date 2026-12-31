"use client";

import { useEffect, useState } from "react";
import Iphone from "@/components/site/Iphone";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import { GARANTIE_TEXT } from "@/lib/garantie-text";
import { useT } from "@/lib/i18n/client";
import { Haken } from "./Szenen";
import g from "./seite.module.css";
import s from "./wunsch.module.css";

/** Die Wunsch-Garantie als Szene (Stefan, 31.12.2026): links tippt jemand einen Satz, darunter läuft der Stand, rechts taucht die fertige Funktion auf einem echten Telefon auf. Drei Beispiele im Wechsel. */
export default function Wunsch() {
  const { t, lang } = useT();
  const x = GARANTIE_TEXT[lang] ?? GARANTIE_TEXT.de;
  const { ref, visible } = useInView<HTMLDivElement>(0.3);
  const [n, setN] = useState(0), [k, setK] = useState(0); // k: getippte Wörter, danach die Stufen
  const worte = t(`site.wunsch.${n + 1}.text`).split(" "), stufe = Math.max(0, k - worte.length);
  useEffect(() => {
    if (prefersReducedMotion()) { setK(worte.length + 3); return; }
    if (!visible) return;
    const w = setTimeout(() => { if (stufe > 3) { setK(0); setN((v) => (v + 1) % 3); } else setK((v) => v + 1); }, k < worte.length ? 130 : stufe === 3 ? 3800 : stufe > 3 ? 300 : 1300);
    return () => clearTimeout(w);
  }, [visible, k, n, stufe, worte.length]);
  return (
    <div ref={ref} className={`${g.buehne} ${s.buehne}`} style={{ "--bild": "url(/media/gemalt/falte-4.webp)" } as React.CSSProperties} aria-hidden data-stufe={Math.min(3, stufe)}>
      <div className={s.zettel}>
        <small>{x.feld}</small>
        <p>{worte.map((w, i) => <span key={`${n}-${i}`} data-da={i < k || undefined}>{w} </span>)}</p>
        <ol>{["s1", "s2", "s3"].map((l, i) => <li key={l} data-da={stufe > i || undefined}><i><Haken /></i>{t(`site.wunsch.${l}`)}</li>)}</ol>
      </div>
      <div className={s.telefon}>
        <Iphone src="/media/neu/app/handy-heute.webp?v=4" />
        <div className={s.neu} data-da={stufe > 2 || undefined}><i><Haken /></i><span><b>{t(`site.wunsch.${n + 1}.card`)}</b><small>{t(`site.wunsch.${n + 1}.sub`)}</small></span></div>
      </div>
    </div>
  );
}
