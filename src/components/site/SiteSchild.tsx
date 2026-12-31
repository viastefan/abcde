"use client";

import { useEffect, useState } from "react";
import { S_PATH } from "@/lib/brand-s";
import { useT } from "@/lib/i18n/client";
import type { SignQr } from "@/lib/signs-qr";
import { useInView, prefersReducedMotion } from "./useInView";
import s from "./schild-site.module.css";

/**
 * Raum-Schild auf der Website (Stefan, 28.12.2026, 14:26: „minimal, richtig modern"): links ein Satz, rechts das Schild und eine Hand mit Handy.
 * Das Handy zeigt drei Schritte: Sterne, Meldung, behoben. Der Code ist echt und führt auf das Muster (/r/muster), das nichts speichert.
 */
const DAUER = [3400, 3400, 3800];

export default function SiteSchild({ qr }: { qr: SignQr }) {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLElement>(0.35);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!visible || prefersReducedMotion()) return;
    const w = setTimeout(() => setI((x) => (x + 1) % 3), DAUER[i]);
    return () => clearTimeout(w);
  }, [visible, i]);
  const h = 5.4, room = t("site.rs.room");
  /* eslint-disable @next/next/no-img-element */
  return (
    <section ref={ref} className={`${s.sek} site-keep`} aria-label={t("site.rs.h")}>
      <div className={s.text}>
        <h2>{t("site.rs.h")}</h2>
        <p>{t("site.rs.p")}</p>
        <ol className={s.stufen}>
          {[1, 2, 3].map((n) => <li key={n}><button type="button" aria-pressed={i === n - 1} onClick={() => setI(n - 1)}><i>{i === n - 1 && visible && <u key={i} style={{ animationDuration: `${DAUER[i]}ms` }} />}</i>{t(`site.rs.step${n}`)}</button></li>)}
        </ol>
        <a className={s.los} href="/r/muster" target="_blank" rel="noopener">{t("site.rs.try")}</a>
        <p className={s.scan}>{t("site.rs.scan")}</p>
      </div>
      <div className={s.bild}>
        <div className={s.schild}>
          <svg className={s.gross} viewBox="0 0 758 1000" aria-hidden><path d={S_PATH} /></svg>
          <strong>{t("site.rs.signH")}</strong>
          <p>{t("site.rs.signP")}</p>
          <a href="/r/muster" target="_blank" rel="noopener" className={s.code} aria-label={t("site.rs.try")}>
            <svg viewBox={`0 0 ${qr.n} ${qr.n}`} aria-hidden><path d={qr.d} fill="#141414" /><svg x={(qr.n - h * 0.758) / 2} y={(qr.n - h) / 2} width={h * 0.758} height={h} viewBox="0 0 758 1000"><path d={S_PATH} fill="#4b9bf0" /></svg></svg>
          </a>
          <span className={s.fuss}><b>{room}</b>{t("site.rs.site")}</span>
        </div>
        {/* Echte Hand mit echtem Telefon, freigestellt; auf dem Display steht die wirkliche Seite hinter dem Schild (Stefan, 31.12.2026). Bild: public/photos/HAND-CREDIT.md */}
        <div className={s.hand} aria-hidden data-i={visible ? i : -1}>
          {["", "-s1", "-s2", "-s3"].map((n) => <img key={n} src={`/media/neu/geraete/hand${n}.webp?v=3`} alt="" width={1500} height={1354} loading="lazy" decoding="async" draggable={false} />)}
        </div>
      </div>
    </section>
  );
}
