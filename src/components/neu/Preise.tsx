"use client";

import Link from "next/link";
import { useState } from "react";
import Gleiter from "@/components/site/Gleiter";
import { useT } from "@/lib/i18n/client";
import { PREIS_TX, type PreisSprache } from "@/lib/preis-texte";
import { JAHR_BEZAHLTE_MONATE, STAFFEL_AB, TARIFE, einstieg, euro, jahresProMonat, monatspreis, proKopf, type TarifId } from "@/lib/tarif";
import { Haken } from "./Szenen";
import g from "./seite.module.css";
import s from "./preise.module.css";

/**
 * Preise im neuen Stil (Stefan, 31.12.2026): drei Karten, je mit farbigem Feld (Ultra in den Farben des Orbits), darunter der Rechner als Bühne. Alle Zahlen aus lib/tarif.ts.
 */
const MAX = 120;
const FOLGE: TarifId[] = ["free", "team", "ultra"];

export default function Preise() {
  const { t, lang } = useT();
  const tx = (k: string, v: Record<string, string | number> = {}) => Object.entries(v).reduce((a, [b, c]) => a.split(`{${b}}`).join(String(c)), PREIS_TX[k]?.[lang as PreisSprache] ?? PREIS_TX[k].de);
  const [n, setN] = useState(15), [jahr, setJahr] = useState(false);
  // Deutsch direkt aus lib/tarif.ts (dort gepflegt), andere Sprachen aus dem Wörterbuch.
  const merkmale = (id: TarifId) => {
    if (lang === "de") return TARIFE[id].features;
    const aus: string[] = [];
    for (let i = 0; i < 20; i++) { const k = `site.tarif.${id}.f${i}`, v = t(k); if (!v || v === k) break; aus.push(v); }
    return aus.length ? aus : TARIFE[id].features;
  };
  const kopf = (id: TarifId) => { const v = proKopf(id) ?? 0; return jahr ? jahresProMonat(v) : v; };
  const summe = (id: TarifId) => { const v = monatspreis(id, n); return jahr ? jahresProMonat(v) : v; };
  const bisFest = (id: TarifId) => Math.floor(einstieg(id) / (proKopf(id) || Infinity));
  return (
    <>
      <section className={g.teil} data-grau>
        <div className={s.oben}>
          <h2>{t("site.preise.tableH2")}</h2>
          <div className={s.zyklus} role="radiogroup" aria-label={t("site.preise.cycle")}>
            <Gleiter />
            <button type="button" role="radio" aria-checked={!jahr} className={!jahr ? "is-on" : ""} onClick={() => setJahr(false)}>{t("site.preise.monthly")}</button>
            <button type="button" role="radio" aria-checked={jahr} className={jahr ? "is-on" : ""} onClick={() => setJahr(true)}>{t("site.preise.yearly")} <em>{t("site.preise.free2", { n: 12 - JAHR_BEZAHLTE_MONATE })}</em></button>
          </div>
        </div>
        <div className={s.karten}>
          {FOLGE.map((id) => (
            <article key={id} data-tarif={id}>
              <div className={s.feld}>
                <h3>{TARIFE[id].name}</h3>
                <p className={s.preis}><b>{id === "free" ? "0 €" : euro(kopf(id))}</b><span>{id === "free" ? tx("frei") : `${tx("pro")}${jahr ? `, ${tx("jahrHin")}` : ""}`}</span></p>
              </div>
              <div className={s.drin}>
                <p className={s.satz}>{lang === "de" ? TARIFE[id].claim : t(`site.tarif.${id}.claim`)}</p>
                <Link prefetch={false} href={id === "free" ? "/register?von=preise" : `/register?von=preise&tarif=${id}`} className={id === "team" ? g.start : g.zweite}>{id === "free" ? tx("start") : tx("waehle", { n: TARIFE[id].name })}</Link>
                <ul>{merkmale(id).map((m) => <li key={m}><Haken /><span>{m}</span></li>)}</ul>
              </div>
            </article>
          ))}
        </div>
        <p className={s.netto}>{tx("netto")}</p>
      </section>

      <section className={g.teil}>
        <h2>{tx("wie")}</h2>
        <div className={`${g.buehne} ${s.rechner}`} style={{ "--bild": "url(/media/gemalt/strom.webp)", "--lage": "60% 50%" } as React.CSSProperties}>
          <div className={s.leute} aria-hidden>
            {Array.from({ length: MAX }, (_, i) => (
              <i key={i} data-da={i < n || undefined} data-ab={i >= STAFFEL_AB - 1 || undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i < 24 ? <img src={`/kugel/p${String(i + 1).padStart(2, "0")}.webp`} alt="" width={44} height={44} loading="lazy" /> : null}
              </i>
            ))}
          </div>
          <div className={s.unten}>
            <label className={s.regler}>
              <b aria-live="polite">{n}</b>
              <input type="range" min={1} max={MAX} value={n} onChange={(e) => setN(Number(e.target.value))} style={{ "--p": `${((n - 1) / (MAX - 1)) * 100}%` } as React.CSSProperties} aria-label={tx("wie")} />
              <small data-an={n >= STAFFEL_AB || undefined}>{tx("r2h", { n: STAFFEL_AB })}</small>
            </label>
            {(["team", "ultra"] as const).map((id) => <p key={id} className={s.summe}><span>{TARIFE[id].name}</span><b>{euro(summe(id))}</b><small>{n <= bisFest(id) ? tx("fest", { n: bisFest(id) }) : tx("monat")}</small></p>)}
          </div>
        </div>
      </section>
    </>
  );
}
