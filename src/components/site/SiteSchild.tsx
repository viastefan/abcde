"use client";

import { useEffect, useState } from "react";
import { S_PATH } from "@/lib/brand-s";
import { useT } from "@/lib/i18n/client";
import type { SignQr } from "@/lib/signs-qr";
import { useInView, prefersReducedMotion } from "./useInView";
import s from "./schild-site.module.css";

/**
 * Raum-Schild auf der Website (Stefan, 28.12.2026, 14:26: „minimal, richtig modern"): links ein Satz, rechts das Schild und ein Handy.
 * Das Handy spielt drei Schritte: Sterne, Meldung, behoben. Der Code ist echt und führt auf das Muster (/r/muster), das nichts speichert.
 */
const STERN = "M12 2.6c.5 0 .95.28 1.17.73l2.35 4.76 5.25.76c1.07.16 1.5 1.47.72 2.23l-3.8 3.7.9 5.23c.18 1.07-.94 1.88-1.9 1.38L12 18.92l-4.69 2.47c-.96.5-2.08-.31-1.9-1.38l.9-5.23-3.8-3.7c-.78-.76-.35-2.07.72-2.23l5.25-.76 2.35-4.76c.22-.45.67-.73 1.17-.73z";
const DAUER = [3400, 3400, 3800];
const Haken = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path pathLength={1} d="M5 12.5l4.5 4.5L19 7" /></svg>;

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
        <div className={s.handy} aria-hidden data-i={i}>
          <div className={s.oben}><span>{t("site.rs.site")}</span><b>{room}</b></div>
          <div className={s.unten} key={i}>
            {i === 0 && <><b>{t("rs.r.ask")}</b><div className={s.sterne}>{[1, 2, 3, 4, 5].map((n) => <svg key={n} viewBox="0 0 24 24" style={{ ["--n" as string]: n }}><path d={STERN} /></svg>)}</div><div className={s.chips}><span data-an>{t("rt.frisch")}</span><span>{t("rt.ordentlich")}</span></div><span className={s.zeile}>{t("rs.r.say")}</span></>}
            {i === 1 && <><b>{t("rs.ask")}</b><div className={s.arten}>{(["fehlt", "kaputt", "sauber", "sonst"] as const).map((k) => <span key={k} data-an={k === "fehlt"}>{t(`rs.${k}`)}</span>)}</div><u>{t("rs.send")}</u></>}
            {i === 2 && <div className={s.fertig}><Haken /><b>{t("rs.k.erledigt")}</b><div className={s.weg}>{["offen", "in_arbeit", "erledigt"].map((k, n) => <span key={k} style={{ ["--n" as string]: n }}><i />{t(`rs.k.${k}`)}</span>)}</div></div>}
          </div>
        </div>
      </div>
    </section>
  );
}
