"use client";

import Link from "next/link";
import { useState } from "react";
import { useInView } from "./useInView";
import WunschGarantie from "./WunschGarantie";
import {
  JAHR_BEZAHLTE_MONATE,
  STAFFEL_AB,
  TARIFE,
  TEAM_STAFFEL_EUR,
  ULTRA_STAFFEL_EUR,
  einstieg,
  euro,
  jahresProMonat,
  monatspreis,
  proKopf,
  type TarifId,
} from "@/lib/tarif";
import { useT } from "@/lib/i18n/client";
import Gleiter from "@/components/site/Gleiter";

/**
 * Preisseite neu (Stefan, 26.12.2026, 18:53: „komplettes modernes neues Design"): oben eine große Fläche in Stahlblau, in der
 * man die Teamgröße zieht. Für jede Person leuchtet ein Feld auf; ab der Staffelgrenze sind die Felder heller, weil sie
 * günstiger sind. Darunter drei Tarife, Garantie und Rechenregeln. Alle Zahlen kommen aus lib/tarif.ts.
 */
type Lang = "de" | "en" | "pl" | "ru";
const TX: Record<string, Record<Lang, string>> = {
  wie: { de: "Wie viele Mitarbeiter arbeiten im Einsatz?", en: "How many employees work on site?", pl: "Ilu pracowników pracuje w terenie?", ru: "Сколько сотрудников работает на объектах?" },
  pro: { de: "je Mitarbeiter und Monat", en: "per employee and month", pl: "za pracownika miesięcznie", ru: "за сотрудника в месяц" },
  frei: { de: "kostenlos, für immer", en: "free, forever", pl: "za darmo, na zawsze", ru: "бесплатно, навсегда" },
  bei: { de: "Bei {n} Mitarbeitern", en: "With {n} employees", pl: "Przy {n} pracownikach", ru: "При {n} сотрудниках" },
  fest: { de: "Fester Preis bis {n} Mitarbeiter", en: "Flat price up to {n} employees", pl: "Stała cena do {n} pracowników", ru: "Твёрдая цена до {n} сотрудников" },
  monat: { de: "im Monat", en: "per month", pl: "miesięcznie", ru: "в месяц" },
  netto: { de: "Alle Preise netto. Einrichtung 0 €.", en: "All prices excl. VAT. Setup €0.", pl: "Wszystkie ceny netto. Wdrożenie 0 €.", ru: "Все цены без НДС. Настройка 0 €." },
  jahrHin: { de: "jährlich bezahlt", en: "billed yearly", pl: "płatne rocznie", ru: "при оплате за год" },
  start: { de: "Kostenlos starten", en: "Start for free", pl: "Zacznij za darmo", ru: "Начать бесплатно" },
  waehle: { de: "{n} wählen", en: "Choose {n}", pl: "Wybierz {n}", ru: "Выбрать {n}" },
  ultraChip: { de: "KI plant selbst", en: "AI plans itself", pl: "AI planuje sama", ru: "ИИ планирует сам" },
  rH: { de: "So rechnen wir.", en: "How we count.", pl: "Jak liczymy.", ru: "Как мы считаем." },
  r1h: { de: "Nur wer im Einsatz arbeitet", en: "Only people working on site", pl: "Tylko osoby w terenie", ru: "Только те, кто на объектах" },
  r1: { de: "Inhaber, Disposition und eingeladene Kunden zählen nie. Stundello zählt selbst, du meldest nichts.", en: "Owners, dispatch and invited clients never count. Stundello counts by itself, you report nothing.", pl: "Właściciel, dyspozycja i zaproszeni klienci nigdy się nie liczą. Stundello liczy samo.", ru: "Владельцы, диспетчеры и приглашённые клиенты не считаются. Stundello считает само." },
  r2h: { de: "Günstiger ab dem {n}.", en: "Cheaper from no. {n}", pl: "Taniej od {n}.", ru: "Дешевле с {n}-го" },
  r2: { de: "Ab dem {n}. Mitarbeiter kostet Plus {a} und Ultra {b} je Mitarbeiter.", en: "From employee no. {n}, Plus costs {a} and Ultra {b} per employee.", pl: "Od {n}. pracownika Plus kosztuje {a}, a Ultra {b} za osobę.", ru: "С {n}-го сотрудника Plus стоит {a}, Ultra {b} за человека." },
  r3h: { de: "Ein klarer Mindestpreis", en: "One clear minimum", pl: "Jasna cena minimalna", ru: "Понятный минимум" },
  r3: { de: "Plus ab {a}, Ultra ab {b} im Monat. Jährlich zahlst du {m} statt 12 Monate.", en: "Plus from {a}, Ultra from {b} per month. Yearly you pay {m} instead of 12 months.", pl: "Plus od {a}, Ultra od {b} miesięcznie. Rocznie płacisz za {m} zamiast 12 miesięcy.", ru: "Plus от {a}, Ultra от {b} в месяц. За год платишь {m} месяцев вместо 12." },
};

const IDS: TarifId[] = ["team", "ultra", "free"];
const SATZ: Record<Lang, string> = {
  de: "Lena, morgen 6 bis 8, Praxis\u00a0Dr.\u00a0Sommer", en: "Lena, tomorrow 6 to 8, Praxis\u00a0Dr.\u00a0Sommer",
  pl: "Lena, jutro od 6 do 8, Praxis\u00a0Dr.\u00a0Sommer", ru: "Лена, завтра с 6 до 8, Praxis\u00a0Dr.\u00a0Sommer",
};
const Haken = () => <svg viewBox="0 0 16 16" aria-hidden><path d="M3 8.6l3.3 3.3L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** Plus in Bewegung: aus einem Satz wird eine Schicht. */
function BildPlus({ lang }: { lang: Lang }) {
  return (
    <div className="px-b px-b1" aria-hidden>
      <p><span>{(SATZ[lang] ?? SATZ.de).split(" ").map((w, i) => <i key={i} style={{ ["--n" as string]: i }}>{w} </i>)}</span></p>
      <div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/kugel/p11.webp" alt="" width={52} height={52} />
        <span><b>Praxis Dr. Sommer</b><small>06:00 – 08:00</small></span>
        <u><Haken /></u>
      </div>
    </div>
  );
}
/** Ultra in Bewegung: die Woche füllt sich selbst, eine Person fällt aus, die nächste rückt nach. */
// Je Tag (Spalte) kommt jede Person höchstens einmal vor.
const WOCHE = ["p07", "p04", "p20", "p22", "p14", "p19", "p11", "p07", "p14", "p04", "p22", "p20", "p11", "p03", "p19"];
function BildUltra({ lang }: { lang: Lang }) {
  const tag = (i: number) => new Date(Date.UTC(2026, 11, 28 + i)).toLocaleDateString(lang, { weekday: "short", timeZone: "UTC" }).replace(".", "");
  return (
    <div className="px-b px-b2" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => <em key={i}>{tag(i)}</em>)}
      {WOCHE.map((k, i) => (
        <span key={i} className={i === 7 ? "ist-weg" : ""} style={{ ["--n" as string]: (i % 5) * 2 + Math.floor(i / 5) }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/kugel/${k}.webp`} alt="" width={72} height={72} loading="lazy" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {i === 7 ? <img className="ist-neu" src="/kugel/p16.webp" alt="" width={72} height={72} loading="lazy" /> : null}
        </span>
      ))}
    </div>
  );
}
const MAX = 120;

export default function PreisSeite() {
  const { t, lang } = useT();
  const { ref: rRef, seen: rSeen } = useInView<HTMLElement>(0.2);
  const tx = (k: string, v: Record<string, string | number> = {}) => {
    let s = TX[k]?.[lang as Lang] ?? TX[k].de;
    for (const [a, b] of Object.entries(v)) s = s.split(`{${a}}`).join(String(b));
    return s;
  };
  const [n, setN] = useState(15);
  const [jahr, setJahr] = useState(false);
  const gratis = 12 - JAHR_BEZAHLTE_MONATE;

  // Deutsch direkt aus lib/tarif.ts (dort gepflegt); andere Sprachen aus dem Wörterbuch, so weit übersetzt.
  const merkmale = (id: TarifId): string[] => {
    if (lang === "de") return TARIFE[id].features;
    const out: string[] = [];
    for (let i = 0; i < 20; i++) {
      const k = `site.tarif.${id}.f${i}`;
      const v = t(k);
      if (!v || v === k) break;
      out.push(v);
    }
    return out.length ? out : TARIFE[id].features;
  };
  const preisKopf = (id: TarifId) => {
    const v = proKopf(id) ?? 0;
    return jahr ? jahresProMonat(v) : v;
  };
  // Bis zu dieser Teamgröße gilt der Mindestpreis: dann steht er als fester Preis da (Stefan, 26.12.2026).
  const bisFest = (id: TarifId) => Math.floor(einstieg(id) / (proKopf(id) || Infinity));
  const summe = (id: TarifId) => {
    const v = monatspreis(id, n);
    return jahr ? jahresProMonat(v) : v;
  };

  return (
    <div className="px">
      <section className="px-hero">
        <div className="px-tx">
          <h1>{t("site.price.h2", { p: proKopf("team") ?? "" })}</h1>
          <p>{t("site.preise.heroText")}</p>
        </div>
        <div className="px-feld" aria-hidden>
          {Array.from({ length: MAX }, (_, i) => (
            <i key={i} className={`${i < n ? "ist-da" : ""}${i >= STAFFEL_AB - 1 ? " ist-ab" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {i < 24 ? <img src={`/kugel/p${String(i + 1).padStart(2, "0")}.webp`} alt="" width={44} height={44} loading="lazy" /> : null}
            </i>
          ))}
        </div>
        <label className="px-regler">
          <span className="px-frage">{tx("wie")}</span>
          <b aria-live="polite">{n}</b>
          <input type="range" min={1} max={MAX} value={n} onChange={(e) => setN(Number(e.target.value))} style={{ ["--p" as string]: `${((n - 1) / (MAX - 1)) * 100}%` }} aria-label={tx("wie")} />
          <small className={n >= STAFFEL_AB ? "ist-an" : ""}>{tx("r2h", { n: STAFFEL_AB })}</small>
        </label>
        <div className="px-summe">
          {(["team", "ultra"] as const).map((id) => <p key={id}><span>{TARIFE[id].name}</span><b>{euro(summe(id))}</b><small>{tx("monat")}</small></p>)}
        </div>
      </section>

      <div className="px-zyklus" role="radiogroup" aria-label={t("site.preise.cycle")}>
        <Gleiter />
        <button type="button" role="radio" aria-checked={!jahr} className={!jahr ? "is-on" : ""} onClick={() => setJahr(false)}>{t("site.preise.monthly")}</button>
        <button type="button" role="radio" aria-checked={jahr} className={jahr ? "is-on" : ""} onClick={() => setJahr(true)}>{t("site.preise.yearly")} <em>{t("site.preise.free2", { n: gratis })}</em></button>
      </div>

      <div className="px-karten">
        {IDS.map((id) => {
          const def = TARIFE[id];
          const top = id === "team";
          return (
            <article key={id} className={`px-k ist-${id}`}>
              {id === "team" ? <BildPlus lang={lang as Lang} /> : id === "ultra" ? <BildUltra lang={lang as Lang} /> : null}
              <div className="px-in">
                <div className="px-links">
                  <div className="px-kopf">
                    <h3>{def.name}</h3>
                    {top && <span className="px-chip">{t("site.preise.popular")}</span>}
                    {id === "ultra" && <span className="px-chip">{tx("ultraChip")}</span>}
                  </div>
                  <p className="px-claim">{lang === "de" ? def.claim : t(`site.tarif.${id}.claim`)}</p>
                  <p className="px-preis">
                    <b>{id === "free" ? "0 €" : euro(preisKopf(id))}</b>
                    <span>{id === "free" ? tx("frei") : `${tx("pro")}${jahr ? `, ${tx("jahrHin")}` : ""}`}</span>
                  </p>
                  {id !== "free" && (
                    <p className="px-bei">
                      <span>{n <= bisFest(id) ? tx("fest", { n: bisFest(id) }) : tx("bei", { n })}</span>
                      <b>{euro(summe(id))} <small>{tx("monat")}</small></b>
                    </p>
                  )}
                  <Link prefetch={false} href={id === "free" ? "/register?von=preise" : `/register?von=preise&tarif=${id}`} className="px-cta">
                    {id === "free" ? tx("start") : tx("waehle", { n: def.name })}
                  </Link>
                </div>
                <ul className="px-liste">{merkmale(id).map((m) => <li key={m}><Haken /><span>{m}</span></li>)}</ul>
              </div>
            </article>
          );
        })}
      </div>
      <p className="px-netto">{tx("netto")}</p>

      <WunschGarantie art="preise" />

      <section ref={rRef} className={`px-regeln ps-regeln${rSeen ? " is-sicht" : ""}`}>
        <h2>{tx("rH")}</h2>
        <div className="px-r3">
          <article><div className="ps-g ps-g1" aria-hidden>{["p04", "p03", "p07", "p01"].map((b, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={b} src={`/kugel/${b}.webp`} alt="" width={44} height={44} style={{ ["--n" as string]: i }} />
          ))}<b className="ps-zahl">4</b></div><h3>{tx("r1h")}</h3><p>{tx("r1")}</p></article>
          <article><div className="ps-g ps-g2" aria-hidden>{[100, 100, 100, 75, 75, 75].map((h, i) => <i key={i} style={{ height: `${h}%`, ["--n" as string]: i }} className={h < 100 ? "is-ab" : ""} />)}<b className="ps-ab">{STAFFEL_AB}</b></div><h3>{tx("r2h", { n: STAFFEL_AB })}</h3><p>{tx("r2", { n: STAFFEL_AB, a: euro(TEAM_STAFFEL_EUR), b: euro(ULTRA_STAFFEL_EUR) })}</p></article>
          <article><div className="ps-g ps-g3" aria-hidden>{Array.from({ length: 12 }, (_, i) => <i key={i} className={i >= JAHR_BEZAHLTE_MONATE ? "is-frei" : ""} style={{ ["--n" as string]: i }} />)}</div><h3>{tx("r3h")}</h3><p>{tx("r3", { a: euro(einstieg("team")), b: euro(einstieg("ultra")), m: JAHR_BEZAHLTE_MONATE })}</p></article>
        </div>
      </section>
    </div>
  );
}
