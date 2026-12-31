"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import Gleiter from "@/components/site/Gleiter";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import { useT } from "@/lib/i18n/client";
import { PREIS_INFO } from "@/lib/preis-info-texte";
import { PREIS_TX, type PreisSprache } from "@/lib/preis-texte";
import { JAHR_BEZAHLTE_MONATE, STAFFEL_AB, TARIFE, einstieg, euro, jahresProMonat, monatspreis, proKopf, type TarifId } from "@/lib/tarif";
import { gesicht } from "./Gesichter";
import UltraGrund from "./UltraGrund";
import Ziffern from "./Ziffern";
import g from "./seite.module.css";
import s from "./preise.module.css";

/**
 * Preise im neuen Stil (Stefan, 31.12.2026): drei Karten, die ganz in ihrer Farbe stehen (Free hell, Plus flach blau ohne Verlauf, Ultra mit lebendigem Grund), darin ein eigenes Feld mit den Merkmalen; die Ziffern rollen beim Wechsel. Darunter der Rechner auf ruhigem Grau: oben Zahl, Regler und Summen, darunter die Leute. Alle Zahlen aus lib/tarif.ts.
 */
/** Das Fenster lädt erst beim Öffnen. */
const PreisInfo = dynamic(() => import("./PreisInfo"), { ssr: false });
const MAX = 120;
const FOLGE: TarifId[] = ["free", "team", "ultra"];

/** Haken als Marke: runde Fläche, der Strich zeichnet sich beim Hineinscrollen. */
export const Marke = () => <i data-marke aria-hidden><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M2.8 6.3l2.2 2.2 4.3-4.7" /></svg></i>;

const ALLES: Record<PreisSprache, string> = { de: "Alles ansehen", en: "See everything", ru: "Показать всё", pl: "Zobacz wszystko" };
export default function Preise() {
  const { t, lang } = useT();
  const tx = (k: string, v: Record<string, string | number> = {}) => Object.entries(v).reduce((a, [b, c]) => a.split(`{${b}}`).join(String(c)), PREIS_TX[k]?.[lang as PreisSprache] ?? PREIS_TX[k].de);
  const [n, setN] = useState(15), [jahr, setJahr] = useState(false), [info, setInfo] = useState<"team" | "ultra" | null>(null), [offen, setOffen] = useState<string[]>([]);
  const ix = PREIS_INFO[lang as PreisSprache] ?? PREIS_INFO.de;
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
              {id === "ultra" && <UltraGrund />}
              <div className={s.feld}>
                <h3>{TARIFE[id].name}</h3>
                <p className={s.satz}>{lang === "de" ? TARIFE[id].claim : t(`site.tarif.${id}.claim`)}</p>
                <p className={s.preis}><Ziffern wert={id === "free" ? "0 €" : euro(kopf(id))} /><span>{id === "free" ? tx("frei") : `${tx("pro")}${jahr ? `, ${tx("jahrHin")}` : ""}`}</span>{id !== "free" && <span key={String(jahr)} className={s.kuendbar}><Marke />{jahr ? ix.jahrKuendbar : ix.monatlichKuendbar}</span>}</p>
                <div className={s.tasten}>
                <Link prefetch={false} href={id === "free" ? "/register?von=preise" : `/register?von=preise&tarif=${id}${jahr ? "&zahlung=jahr" : ""}`}>{id === "free" ? tx("start") : tx("waehle", { n: TARIFE[id].name })}</Link>
                  {id !== "free" && <button type="button" onClick={() => setInfo(id)} aria-haspopup="dialog"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 11.2v5M12 7.7v.1" /></svg>{ix.auf}</button>}
                </div>
              </div>
              {/* Am Handy zuerst vier Punkte, der Rest auf Tippen (Stefan, 31.12.2026: „weniger Inhalt") */}
              <ul data-offen={offen.includes(id) || undefined}>{merkmale(id).map((m, i) => <li key={m} style={{ "--i": i } as CSSProperties}><Marke /><span>{m}</span></li>)}{merkmale(id).length > 4 && !offen.includes(id) && <li className={s.alles}><button type="button" onClick={() => setOffen((x) => [...x, id])}>{ALLES[lang as PreisSprache] ?? ALLES.de}</button></li>}</ul>
            </article>
          ))}
        </div>
        <p className={s.netto}>{tx("netto")}</p>
        {info && <PreisInfo start={info} n={n} jahr={jahr} lang={lang as PreisSprache} zu={() => setInfo(null)} />}
      </section>

      <section className={g.teil}>
        <h2>{tx("wie")}</h2>
        <div className={`${g.buehne} ${s.rechner}`}>
          <div className={s.werte}>
            <label className={s.regler}>
              <b aria-live="polite">{n}</b>
              <input type="range" min={1} max={MAX} value={n} onChange={(e) => setN(Number(e.target.value))} style={{ "--p": `${((n - 1) / (MAX - 1)) * 100}%` } as CSSProperties} aria-label={tx("wie")} />
              <small data-an={n >= STAFFEL_AB || undefined}>{tx("r2h", { n: STAFFEL_AB })}</small>
            </label>
            {(["team", "ultra"] as const).map((id) => <p key={id} className={s.summe} data-tarif={id}>{id === "ultra" && <UltraGrund />}<span>{TARIFE[id].name}</span><b><Ziffern wert={euro(summe(id))} /></b><small>{[tx("monat"), jahr && tx("jahrHin"), n <= bisFest(id) && tx("fest", { n: bisFest(id) })].filter(Boolean).join(", ")}</small></p>)}
          </div>
          <div className={s.leute} aria-hidden>
            {Array.from({ length: MAX }, (_, i) => (
              <i key={i} data-da={i < n || undefined} data-ab={i >= STAFFEL_AB - 1 || undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i < STAFFEL_AB - 1 ? <img src={`/kugel/${i < 24 ? `p${String(i + 1).padStart(2, "0")}` : "mp-team-1"}.webp`} alt="" width={44} height={44} loading="lazy" /> : null}
              </i>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

/** Achtzehn Plätze im Team: Beispielnamen aus Gesichter.tsx, dazu Bilder mit Kopfmitte (x, y) und Vergrößerung. */
const bild = (n: string, x: number, y: number, k: number): CSSProperties => { const l = (v: number) => `${Math.min(1, Math.max(0, (v * k - 0.5) / (k - 1))) * 100}%`; return { backgroundImage: `url(/kugel/p${n}.webp)`, backgroundPosition: `${l(x)} ${l(y)}`, backgroundSize: `${k * 100}%` }; };
const LEUTE = [gesicht("Lena"), gesicht("Marco"), gesicht("Anna"), bild("04", 0.5, 0.38, 1.3), bild("06", 0.71, 0.27, 2.1), gesicht("Amir"), bild("07", 0.67, 0.26, 2), bild("15", 0.45, 0.5, 1.7), gesicht("Kerstin"), bild("12", 0.48, 0.55, 1.6), bild("11", 0.46, 0.24, 2), gesicht("Jonas"), bild("16", 0.5, 0.32, 1.6), bild("21", 0.57, 0.25, 1.9), bild("05", 0.52, 0.45, 1.2), bild("02", 0.55, 0.26, 2.1), bild("10", 0.46, 0.28, 2), bild("23", 0.55, 0.45, 2)];
const LAUF = [15, 16, 17, 18, 17, 16];
/**
 * Wer zahlt, wer nutzt (Stefan, 31.12.2026: „moderner, neuartiger, einfacher"): ein Gesicht und der Monatspreis, daneben das ganze Team und 0 €. Von selbst kommt jemand dazu und geht wieder, der Preis rollt mit; den Regler dazu hat der Rechner oben.
 */
export function Rechnung({ x }: { x: { ch: string; cl: string[]; th: string; tl: string[]; rech: string; fuer: string; netto: string; frei: string } }) {
  const { ref, visible } = useInView<HTMLDivElement>(0.4), [k, setK] = useState(0);
  useEffect(() => { if (!visible || prefersReducedMotion()) return; const w = setTimeout(() => setK((v) => v + 1), k ? 2300 : 1200); return () => clearTimeout(w); }, [visible, k]);
  const n = LAUF[k % 6], mehr = n - LAUF[(k + 5) % 6], zeilen = (l: string[]) => <ul>{l.map((y) => <li key={y}>{y}</li>)}</ul>;
  return (
    <div ref={ref} className={s.rechnung}>
      <article>
        <h3>{x.ch}</h3>
        <p className={s.betrag}><Ziffern wert={euro(monatspreis("team", n))} />{k > 0 && <em key={k} data-weg={mehr < 0 || undefined} aria-hidden>{mehr < 0 ? "−" : "+"}{euro(proKopf("team") ?? 0)}</em>}</p>
        <p className={s.zusatz}>{x.rech}, {x.netto}. <span>{x.fuer.replace("{n}", String(n))}.</span></p>
        <div className={s.eins} aria-hidden><i style={gesicht("Petra")} /></div>
        {zeilen(x.cl)}
      </article>
      <article>
        <h3>{x.th}</h3>
        <p className={s.betrag}><Ziffern wert={euro(0)} /></p>
        <p className={s.zusatz}>{x.frei}.</p>
        <div className={s.viele} aria-hidden>{LEUTE.map((g, i) => <i key={i} data-da={i < n || undefined}><u style={g} /></i>)}</div>
        {zeilen(x.tl)}
      </article>
    </div>
  );
}
