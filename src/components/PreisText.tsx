"use client";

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

/** „Stundello App“ im Satz: davor das App-Symbol im Apple-Format (abgerundetes Quadrat), direkt am Text. */
function appName(text: string) {
  return text.split(/(Stundello(?: [Aa]pp)?)/).map((part, i) =>
    /^Stundello/.test(part) ? (
      <span key={i} className="pt-app">
        <i className="pt-logo" aria-hidden />
        <span>{part}</span>
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

export default function PreisText() {
  const { t, lang } = useT();
  const wrap = useRef<HTMLDivElement>(null);
  const sec = useRef<HTMLElement>(null);

  // Mobil: Der Bildcontainer wächst beim Hinscrollen von schmal auf volle Breite (--pt-g von 0 bis 1).
  useEffect(() => {
    const el = sec.current;
    if (!el) return;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const lauf = () => {
      raf = 0;
      const vh = window.innerHeight || 800;
      const top = el.getBoundingClientRect().top;
      const g = ruhig ? 1 : Math.min(1, Math.max(0, (vh * 0.95 - top) / (vh * 0.6)));
      el.style.setProperty("--pt-g", g.toFixed(3));
    };
    const an = () => { if (!raf) raf = requestAnimationFrame(lauf); };
    lauf();
    window.addEventListener("scroll", an, { passive: true });
    window.addEventListener("resize", an);
    return () => { window.removeEventListener("scroll", an); window.removeEventListener("resize", an); if (raf) cancelAnimationFrame(raf); };
  }, []);
  const [gar, setGar] = useState(false);
  const [offen, setOffen] = useState<TarifId | null>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const zu = useRef<ReturnType<typeof setTimeout> | null>(null);
  const oeffnen = (id: TarifId, el: HTMLElement) => {
    if (zu.current) clearTimeout(zu.current);
    const w = wrap.current;
    if (!w) return;
    const breite = Math.min(300, w.clientWidth);
    setPos({ left: Math.max(0, Math.min(el.offsetLeft, w.clientWidth - breite)), top: el.offsetTop + el.offsetHeight + 12 });
    setOffen(id);
  };
  // Tippen außerhalb oder Escape schließt die Karte (auf dem Handy gibt es kein Mouseover).
  useEffect(() => {
    if (!offen) return;
    const zuKlick = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.closest?.(".pt-pop, .pt-tok")) setOffen(null);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOffen(null); };
    document.addEventListener("pointerdown", zuKlick);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", zuKlick); document.removeEventListener("keydown", esc); };
  }, [offen]);
  const spaeter = () => { if (zu.current) clearTimeout(zu.current); zu.current = setTimeout(() => setOffen(null), 160); };
  const halten = () => { if (zu.current) clearTimeout(zu.current); };
  const karte = (id: TarifId) => {
    const staffel = id === "team" ? TEAM_STAFFEL_EUR : ULTRA_STAFFEL_EUR;
    return (
      <div className="pt-pop" role="tooltip" style={{ left: pos.left, top: pos.top }} onMouseEnter={halten} onMouseLeave={spaeter}>
        <b className="pt-pop-n">{TARIFE[id].name}</b>
        {id === "free" ? (
          <p className="pt-pop-p"><strong>0 €</strong> <span>{t("site.preis3.free")}</span></p>
        ) : (
          <p className="pt-pop-p"><strong>{euro(proKopf(id) ?? 0)}</strong><span>{t("site.preis3.staffel", { n: String(STAFFEL_AB), p: euro(staffel) })}</span></p>
        )}
        <ul>
          {[0, 1].map((i) => <li key={i}>{t(`site.tarif.${id}.f${i}`)}</li>)}
        </ul>
      </div>
    );
  };
  const label = (id: TarifId) =>
    id === "free" ? t("site.preis3.free") : t(id === "team" ? "site.preis3.plus" : "site.preis3.ultra", { p: euro(proKopf(id) ?? 0) });

  const text = t("site.preis3.text", { n: String(STAFFEL_AB) });
  const teile = text.split(/(\{free\}|\{plus\}|\{ultra\}|\{garantie\})/);

  return (
    <section className="pt" ref={sec} aria-label={t("site.preis3.h3")}>
      <span className="pt-glas" aria-hidden><i /><i /><i /></span>
      <div className="pt-in">
        <h3 className="pt-h">{t("site.preis3.h3")}</h3>
        <div className="pt-wrap" ref={wrap}>
          <p className="pt-p">
            {teile.map((s, i) => {
              const id = IDS.find((x) => TOKEN[x] === s);
              if (s === "{garantie}") {
                return <span key={i} role="button" tabIndex={0} className="pt-tok" onClick={() => setGar(true)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setGar(true); } }}>{t("site.preis3.garantie", { p: euro(GARANTIE_EUR) })}</span>;
              }
              if (!id) return <Fragment key={i}>{appName(s)}</Fragment>;
              return (
                <span key={i} role="button" tabIndex={0} className={`pt-tok pt-tok-${id}`} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); oeffnen(id, e.currentTarget); } }} aria-expanded={offen === id} onMouseEnter={(e) => oeffnen(id, e.currentTarget)} onMouseLeave={spaeter} onClick={(e) => oeffnen(id, e.currentTarget)} onFocus={(e) => oeffnen(id, e.currentTarget)}>{label(id)}</span>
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

/** Garantie erklärt: sachlich, ohne Schmuck. Zuerst das Wichtigste, dann der Rechner, dann das Kleingedruckte. */
function GarantieInhalt() {
  const { t } = useT();
  const pkt = [
    ["site.garantie.1t", "site.garantie.1p"],
    ["site.garantie.2t", "site.garantie.2p"],
    ["site.garantie.3t", "site.garantie.3p"],
  ];
  return (
    <div className="gar2">
      <h3 className="gar2-h">{t("site.garantie.t")}</h3>
      <p className="gar2-lead">{t("site.garantie.lead")}</p>
      <p className="gar2-preis"><b>{euro(GARANTIE_EUR)}</b> {t("site.garantie.sub")}</p>
      <ul className="gar2-pkt">
        {pkt.map(([h, p]) => (
          <li key={h}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12.5l5 5L20 6.5" /></svg>
            <div><b>{t(h)}</b><p>{t(p)}</p></div>
          </li>
        ))}
      </ul>
      <GarantieRechner />
      <h4 className="gar2-rk">{t("site.garantie.r")}</h4>
      <ul className="gar2-klein">
        {["r1", "r2", "r3", "r4"].map((k) => <li key={k}>{t(`site.garantie.${k}`)}</li>)}
      </ul>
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
