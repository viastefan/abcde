"use client";

import type { CSSProperties } from "react";
import { SFlach } from "@/components/Logo";
import { useT } from "@/lib/i18n/client";
import s from "./buehnen.module.css";

/** Vier Szenen des Marktplatzes für den Film: einstellen, benachrichtigen, zusagen, bewerten. Alles Beispiele, die Köpfe sind Symbolbilder (public/kugel/CREDITS.md). */
/* eslint-disable @next/next/no-img-element */
const Stern = ({ n = 0 }: { n?: number }) => <svg viewBox="0 0 24 24" aria-hidden style={{ "--i": n } as CSSProperties}><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z" fill="currentColor" /></svg>;
const Sterne = () => <u>{[0, 1, 2, 3, 4].map((n) => <Stern key={n} n={n} />)}</u>;

export function Einstellen() {
  const { t } = useT();
  return (
    <div className={`${s.fenster} ${s.angebot}`}>
      <header><b>{t("site.mp.firma.cta")}</b></header>
      {[["site.neu.mk.objekt", "Praxis Dr. Sommer"], ["site.neu.mk.wann", t("site.mb.j1")], ["site.neu.mk.preis", "72 €"], ["site.neu.mk.fertig", t("site.neu.mk.was")]].map(([k, v], i) => <div key={k} style={{ "--i": i + 1 } as CSSProperties}><small>{t(k)}</small><b>{v}</b></div>)}
      <em>{t("site.mp.ab.s1")}</em>
    </div>
  );
}
export function Benachrichtigen() {
  const { t } = useT();
  return (
    <div className={s.nahe}>
      <img src="/media/neu/karte.webp" alt="" loading="lazy" draggable={false} /><i />
      {[["p07", 20, 26], ["p04", 70, 16], ["p20", 76, 58], ["p11", 46, 45]].map(([k, x, y]) => <img key={k} src={`/kugel/${k}.webp`} alt="" loading="lazy" style={{ left: `${x}%`, top: `${y}%` }} />)}
      <div className={s.ruf}><SFlach /><span><b>{t("site.neu.mk.neu")}</b><small>Praxis Dr. Sommer, 72 €</small></span></div>
    </div>
  );
}
export function Zusagen() {
  const { t } = useT();
  return <div className={s.profile}>{[["p07", "Anna", "3 km"], ["p04", "Marco", "5 km"]].map(([k, n, km], i) => <div key={k} className={`${s.fenster} ${s.profil}`} data-leise={i || undefined}><img src={`/kugel/${k}.webp`} alt="" loading="lazy" /><b>{n}</b><Sterne /><small>{t("site.mb.nah")}, {km}</small><em>{t("site.mb.zusagen")}</em></div>)}</div>;
}
export function Bewerten() {
  const { t } = useT();
  return <div className={`${s.fenster} ${s.sterne}`}><div><img src="/kugel/p07.webp" alt="" loading="lazy" /><img src="/media/neu/app/raum-praxis.webp?v=2" alt="" loading="lazy" /></div><Sterne /><b>{t("site.mp.ab.s4")}</b></div>;
}
