"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { GARANTIE_EUR, STAFFEL_AB, TEAM_MINDEST_EUR, TEAM_PREIS_EUR_PRO_PERSON, ULTRA_MINDEST_EUR, ULTRA_PREIS_EUR_PRO_PERSON, TARIFE, TEAM_STAFFEL_EUR, ULTRA_STAFFEL_EUR, einstieg, euro, proKopf, type TarifId } from "@/lib/tarif";
import { useT } from "@/lib/i18n/client";
import Sheet from "./Sheet";

/**
 * Preise als Fließtext (Stefan, 15.12.2026, 21:40): ein ruhiger Absatz, die
 * drei Tarife stehen mitten im Satz. Mouseover oder Klick öffnet eine kleine
 * Karte mit Preis und allem, was dabei ist. Alle Zahlen kommen aus lib/tarif.ts.
 */
const IDS: TarifId[] = ["free", "team", "ultra"];
const TOKEN = { free: "{free}", team: "{plus}", ultra: "{ultra}" } as const;

/** Zahl und € bleiben zusammen, keine Zeile beginnt mit „€.“ */
const nb = (x: string) => x.replace(/ (€|%)/g, "\u00A0$1").replace(/(\d) (je|pro) /g, "$1 $2 ");

export default function PreisText() {
  const { t, lang } = useT();
  const wrap = useRef<HTMLDivElement>(null);
  const [offen, setOffen] = useState<TarifId | null>(null);
  const [gar, setGar] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const zu = useRef<ReturnType<typeof setTimeout> | null>(null);

  const label = (id: TarifId) =>
    id === "free" ? t("site.preis3.free") : t(id === "team" ? "site.preis3.plus" : "site.preis3.ultra", { p: euro(proKopf(id) ?? 0) });

  const oeffnen = useCallback((id: TarifId, el: HTMLElement) => {
    if (zu.current) clearTimeout(zu.current);
    const w = wrap.current;
    if (!w) return;
    const breite = Math.min(380, w.clientWidth);
    const left = Math.max(0, Math.min(el.offsetLeft, w.clientWidth - breite));
    setPos({ left, top: el.offsetTop + el.offsetHeight + 10 });
    setOffen(id);
  }, []);
  const spaeter = useCallback(() => {
    if (zu.current) clearTimeout(zu.current);
    zu.current = setTimeout(() => setOffen(null), 220);
  }, []);
  const halten = useCallback(() => { if (zu.current) clearTimeout(zu.current); }, []);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOffen(null);
    const aussen = (e: PointerEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOffen(null); };
    window.addEventListener("keydown", esc);
    window.addEventListener("pointerdown", aussen);
    return () => { window.removeEventListener("keydown", esc); window.removeEventListener("pointerdown", aussen); };
  }, []);

  const text = t("site.preis3.text", { n: String(STAFFEL_AB) });
  const teile = text.split(/(\{free\}|\{plus\}|\{ultra\}|\{garantie\})/);

  const karte = (id: TarifId) => {
    const staffel = id === "team" ? TEAM_STAFFEL_EUR : ULTRA_STAFFEL_EUR;
    return (
      <div className="pt-card" role="dialog" aria-label={TARIFE[id].name} style={{ left: pos.left, top: pos.top }} onMouseEnter={halten} onMouseLeave={spaeter}>
        <div className="pt-card-kopf">
          <b>{TARIFE[id].name}</b>
          <span>{t(`site.tarif.${id}.claim`)}</span>
        </div>
        {id !== "free" ? (
          <p className="pt-card-preis">
            <b>{nb(euro(proKopf(id) ?? 0))}</b> {nb(t("site.preise.monthLine", { m: euro(einstieg(id)) }))}
            <br />
            {nb(t("site.preis3.staffel", { n: String(STAFFEL_AB), p: euro(staffel) }))}
            <br />
            {nb(t("site.preis3.setup0", { p: euro(GARANTIE_EUR) }))}. {nb(t("site.preis3.netto"))}
          </p>
        ) : (
          <p className="pt-card-preis"><b>0 €</b></p>
        )}
        <ul className="pt-card-liste">
          {TARIFE[id].features.map((f, i) => (
            <li key={f}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12.5l5 5L20 6.5" /></svg>
              {t(`site.tarif.${id}.f${i}`)}
            </li>
          ))}
        </ul>
        <Link href="/preise" className="pt-card-link">{t("site.preis3.alle").replace(/\s*→\s*$/, "")}<svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden><path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></Link>
      </div>
    );
  };

  return (
    <section className="pt" aria-label={t("site.preis3.h3")}>
      <div className="pt-in">
        <h3 className="pt-h">{t("site.preis3.h3")}</h3>
        <div className="pt-wrap" ref={wrap}>
          <p className="pt-p">
            {teile.map((s, i) => {
              const id = IDS.find((x) => TOKEN[x] === s);
              if (s === "{garantie}") {
                return <button key={i} type="button" className="pt-tok" onClick={() => setGar(true)}>{t("site.preis3.garantie", { p: euro(GARANTIE_EUR) })}</button>;
              }
              if (!id) return <Fragment key={i}>{s}</Fragment>;
              return (
                <button
                  key={i}
                  type="button"
                  className={`pt-tok ${offen === id ? "is-on" : ""}`}
                  aria-expanded={offen === id}
                  onMouseEnter={(e) => oeffnen(id, e.currentTarget)}
                  onMouseLeave={spaeter}
                  onFocus={(e) => oeffnen(id, e.currentTarget)}
                  onClick={(e) => (offen === id ? setOffen(null) : oeffnen(id, e.currentTarget))}
                >
                  {label(id)}
                </button>
              );
            })}
          </p>
          {offen && karte(offen)}
        </div>
        <div className="pt-chips">
          <span className="pt-chip">{t("site.preis3.chip0")}</span>
          <button type="button" className="pt-chip is-link" onClick={() => setGar(true)}>
            {t("site.preis3.chip1", { p: euro(GARANTIE_EUR) })}
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 9h.01" /><path d="M11 12h1v4h1" /><circle cx="12" cy="12" r="9" /></svg>
          </button>
        </div>
      </div>
      <Sheet open={gar} onClose={() => setGar(false)} label={t("site.garantie.t")} title={t("site.garantie.t")}>
        <GarantieInhalt />
      </Sheet>
    </section>
  );
}

/** Garantie erklärt: grosse Zahl, drei Punkte mit 3D-Icons, das Kleingedruckte verständlich. */
function GarantieInhalt() {
  const { t } = useT();
  const pkt = [
    { i: "wunsch", h: "site.garantie.1t", p: "site.garantie.1p" },
    { i: "geld", h: "site.garantie.2t", p: "site.garantie.2p" },
    { i: "kalender", h: "site.garantie.3t", p: "site.garantie.3p" },
  ];
  return (
    <div className="gar">
      <div className="gar-top">
        <h3 className="gar-h">{t("site.garantie.t")}</h3>
        <p className="gar-lead">{t("site.garantie.lead")}</p>
        <p className="gar-num"><b>{euro(GARANTIE_EUR)}</b><span>{t("site.garantie.sub")}</span></p>
      </div>
      <ul className="gar-list">
        {pkt.map((x, k) => (
          <li key={x.i} style={{ ["--k" as string]: k }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/icons3d/${x.i}.png`} alt="" draggable={false} />
            <div><b>{t(x.h)}</b><p>{t(x.p)}</p></div>
          </li>
        ))}
      </ul>
      <GarantieRechner />
      <details className="gar-det">
        <summary>{t("site.garantie.r")}</summary>
        <ul className="gar-klein">
          {["r1", "r2", "r3", "r4"].map((k) => <li key={k}>{t(`site.garantie.${k}`)}</li>)}
        </ul>
      </details>
    </div>
  );
}

/** Rechner: Tarif und Mitarbeiter wählen, unten steht immer der Monatspreis plus einmalig die Garantie. */
function GarantieRechner() {
  const { t } = useT();
  const [plan, setPlan] = useState<"team" | "ultra">("team");
  const [n, setN] = useState(10);
  const pro = plan === "team" ? (TEAM_PREIS_EUR_PRO_PERSON ?? 48) : (ULTRA_PREIS_EUR_PRO_PERSON ?? 69);
  const stf = plan === "team" ? TEAM_STAFFEL_EUR : ULTRA_STAFFEL_EUR;
  const min = plan === "team" ? TEAM_MINDEST_EUR : ULTRA_MINDEST_EUR;
  const voll = Math.min(n, STAFFEL_AB - 1);
  const monat = Math.max(min, voll * pro + Math.max(0, n - voll) * stf);
  const jahr = monat * 12 + GARANTIE_EUR;
  return (
    <div className="gar-re">
      <div className="gar-re-row">
        <span>{t("site.garantie.rech.plan")}</span>
        <div className="gar-seg" role="tablist">
          {(["team", "ultra"] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={plan === id} className={plan === id ? "is-on" : ""} onClick={() => setPlan(id)}>{TARIFE[id].name}</button>
          ))}
        </div>
      </div>
      <div className="gar-re-row">
        <span>{t("site.garantie.rech.ma")}</span>
        <div className="gar-step">
          <button type="button" aria-label="−" onClick={() => setN((v) => Math.max(1, v - 1))}>−</button>
          <b>{n}</b>
          <button type="button" aria-label="+" onClick={() => setN((v) => Math.min(200, v + 1))}>+</button>
        </div>
      </div>
      <div className="gar-re-sum">
        <p><span>{t("site.garantie.rech.mon")}</span><b>{euro(monat)}</b></p>
        <p><span>{t("site.garantie.rech.ein")}</span><b>{euro(GARANTIE_EUR)}</b></p>
        <p className="is-dez"><span>{t("site.garantie.rech.jahr")}</span><b>{euro(jahr)}</b></p>
      </div>
      <small>{t("site.garantie.rech.netto", { n: String(STAFFEL_AB) })}</small>
    </div>
  );
}
