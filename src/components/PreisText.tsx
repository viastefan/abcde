"use client";

import MailAnfrage from "./MailAnfrage";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { EINRICHTUNG_EUR, STAFFEL_AB, TARIFE, TEAM_STAFFEL_EUR, ULTRA_STAFFEL_EUR, einstieg, euro, monatspreis, proKopf, type TarifId } from "@/lib/tarif";
import { useT } from "@/lib/i18n/client";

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
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const zu = useRef<ReturnType<typeof setTimeout> | null>(null);

  const BSP: Record<string, { kopf: string; fuss: string }> = {
    de: { kopf: "Beispiel: 10 Mitarbeiter im Monat", fuss: "Preise aus der Preisliste, ohne Einrichtung." },
    en: { kopf: "Example: 10 employees per month", fuss: "Prices from the price list, excluding setup." },
    pl: { kopf: "Przykład: 10 pracowników miesięcznie", fuss: "Ceny z cennika, bez wdrożenia." },
    ru: { kopf: "Пример: 10 сотрудников в месяц", fuss: "Цены из прайса, без настройки." },
  };
  const bsp = BSP[lang as string] || BSP.de;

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
  const teile = text.split(/(\{free\}|\{plus\}|\{ultra\})/);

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
            {nb(t("site.preise.setup", { p: euro(EINRICHTUNG_EUR[id]) }))}. {nb(t("site.preis3.netto"))}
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
        <div className="pt-duo">
          <figure className="pt-bild pt-bild-a">
            <img src="/photos/portrait-kraft-1.jpg" alt="Lächelnde Reinigungskraft in dunkler Arbeitskleidung mit Sprühflasche" width={1600} height={2400} loading="lazy" decoding="async" />
        </figure>
          <figure className="pt-bild pt-bild-b" style={{ backgroundImage: "url(/photos/reinigungswagen-1.jpg)" }} aria-label={bsp.kopf}>
            <div className="pt-glas">
              <p className="pt-glas-k">{bsp.kopf}</p>
              {(["free", "team", "ultra"] as TarifId[]).map((id) => (
                <p key={id} className="pt-glas-z">
                  <span>{TARIFE[id].name}</span>
                  <b>{id === "free" ? "0 €" : `${euro(monatspreis(id, 10))}`}</b>
                </p>
              ))}
              <p className="pt-glas-f">{bsp.fuss}</p>
            </div>
          </figure>
        </div>
        <MailAnfrage />
      </div>
    </section>
  );
}
