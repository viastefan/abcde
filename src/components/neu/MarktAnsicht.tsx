"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import s from "./markt.module.css";

/** Marktplatz zum Anklicken (Stefan, 31.12.2026): einmal als Selbstständige, einmal als Betrieb. Links die Liste, rechts die Karte; Liste und Nadeln gehören zusammen. Die Taste steht fest unter der Liste, beim Wechseln rückt nichts. Alles Beispiele, die Köpfe sind Symbolbilder (public/kugel/CREDITS.md). */
const JOBS = [["/photos/k/praxis-raum-1.webp", "Praxis Dr. Sommer", "site.mb.j1", "72 €", 46, 40], ["/photos/k/buero-kunde-1.webp", "Büro am Stadtpark", "site.mb.j2", "56 €", 24, 66], ["/photos/k/reinigung-treppenhaus.webp", "Treppenhaus Lindenstraße", "site.mb.j3", "190 €", 74, 62]] as const;
const LEUTE = [["/kugel/p07.webp", "Anna", "3 km", "", 40, 34], ["/kugel/p04.webp", "Marco", "5 km", "", 72, 44], ["/kugel/p20.webp", "Kerstin", "8 km", "", 28, 70]] as const;

export default function MarktAnsicht() {
  const { t } = useT();
  const [fee, setFee] = useState(true), [n, setN] = useState(0), [ja, setJa] = useState<string[]>([]);
  const liste = fee ? JOBS : LEUTE, name = liste[n][1], zu = ja.includes(name);
  /* eslint-disable @next/next/no-img-element */
  return (
    <div className={s.ansicht}>
      <div className={s.links}>
        <div className={s.wahl} role="radiogroup" aria-label={t("site.mb.wahl")}>{[true, false].map((x) => <button key={String(x)} type="button" role="radio" aria-checked={fee === x} onClick={() => { setFee(x); setN(0); }}>{t(x ? "site.mb.fee" : "site.mb.firma")}</button>)}</div>
        <ul key={String(fee)}>
          {liste.map(([bild, h, p, geld], i) => (
            <li key={h} data-an={i === n || undefined}>
              <button type="button" className={s.zeile} onClick={() => setN(i)} aria-pressed={i === n}><img src={bild} alt="" width={52} height={52} loading="lazy" data-rund={!fee || undefined} /><span><b>{h}</b><small>{fee ? t(p) : `${t("site.mb.nah")}, ${p}`}</small></span><em>{ja.includes(h) && <i>✓</i>}{geld}</em></button>
            </li>
          ))}
        </ul>
        <button type="button" className={s.ja} data-ja={zu || undefined} aria-pressed={zu} aria-label={`${t(fee ? "site.mb.annehmen" : "site.mb.zusagen")}: ${name}`} onClick={() => setJa((v) => (zu ? v.filter((x) => x !== name) : [...v, name]))}>{zu ? "✓ " : ""}{t(fee ? "site.mb.annehmen" : "site.mb.zusagen")}</button>
        <small className={s.hinweis}>{t("site.mb.beispiel")}</small>
      </div>
      <div className={s.karte} aria-hidden>
        <img src="/media/neu/karte.webp" alt="" loading="lazy" decoding="async" draggable={false} />
        {liste.map(([bild, h, , geld, x, y], i) => <button key={h} type="button" tabIndex={-1} data-an={i === n || undefined} style={{ left: `${x}%`, top: `${y}%` }} onClick={() => setN(i)}>{geld || <img src={bild} alt="" />}</button>)}
      </div>
    </div>
  );
}
