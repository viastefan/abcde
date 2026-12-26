"use client";

import Link from "next/link";
import { useState } from "react";
import { useInView } from "./useInView";
import {
  GARANTIE_EUR,
  GARANTIE_MONATE,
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

/**
 * Preisseite neu (Stefan, 17.12.2026, 19:06): ein Regler für die Teamgröße, ein Schalter
 * Monat/Jahr, drei gleich hohe Karten mit Monatssumme, darunter Garantie und Rechenregeln.
 * Alle Zahlen kommen aus lib/tarif.ts.
 */
type Lang = "de" | "en" | "pl" | "ru";
const TX: Record<string, Record<Lang, string>> = {
  wie: { de: "Wie viele Mitarbeiter arbeiten im Einsatz?", en: "How many employees work on site?", pl: "Ilu pracowników pracuje w terenie?", ru: "Сколько сотрудников работает на объектах?" },
  pro: { de: "je Mitarbeiter und Monat", en: "per employee and month", pl: "za pracownika miesięcznie", ru: "за сотрудника в месяц" },
  frei: { de: "kostenlos, für immer", en: "free, forever", pl: "za darmo, na zawsze", ru: "бесплатно, навсегда" },
  bei: { de: "Bei {n} Mitarbeitern", en: "With {n} employees", pl: "Przy {n} pracownikach", ru: "При {n} сотрудниках" },
  fest: { de: "Fester Preis bis {n} Mitarbeiter", en: "Flat price up to {n} employees", pl: "Stała cena do {n} pracowników", ru: "Твёрдая цена до {n} сотрудников" },
  monat: { de: "im Monat", en: "per month", pl: "miesięcznie", ru: "в месяц" },
  netto: { de: "Alle Preise netto.", en: "All prices excl. VAT.", pl: "Wszystkie ceny netto.", ru: "Все цены без НДС." },
  jahrHin: { de: "jährlich bezahlt", en: "billed yearly", pl: "płatne rocznie", ru: "при оплате за год" },
  start: { de: "Kostenlos starten", en: "Start for free", pl: "Zacznij za darmo", ru: "Начать бесплатно" },
  waehle: { de: "{n} wählen", en: "Choose {n}", pl: "Wybierz {n}", ru: "Выбрать {n}" },
  ultraChip: { de: "KI plant selbst", en: "AI plans itself", pl: "AI planuje sama", ru: "ИИ планирует сам" },
  gH: { de: "Einrichtung 0 €. Garantie {g} für {m} Monate.", en: "Setup €0. Guarantee {g} for {m} months.", pl: "Wdrożenie 0 €. Gwarancja {g} na {m} miesięcy.", ru: "Настройка 0 €. Гарантия {g} на {m} месяцев." },
  gT: { de: "Stundello richtest du selbst in der App ein. Das geht so schnell, dass du dafür keine Demo buchen musst. Wenn du magst, richten wir es mit dir ein, ohne Einrichtungsgebühr. Mit der Garantie setzen wir deine Änderungswünsche ein Jahr lang direkt in der App um, wenn sie zu deiner Branche passen. Einmalig beim ersten Buchen.", en: "You set Stundello up yourself, right in the app. It is quick enough that you do not need to book a demo. If you like, we set it up with you, with no setup fee. With the guarantee we build your change requests straight into the app for a year, as long as they fit your industry. Paid once with your first booking.", pl: "Stundello wdrażasz samodzielnie w aplikacji. To idzie tak szybko, że nie musisz umawiać demo. Jeśli chcesz, wdrożymy je razem z Tobą, bez opłaty. W ramach gwarancji przez rok wprowadzamy Twoje życzenia bezpośrednio w aplikacji, jeśli pasują do branży. Płatne jednorazowo przy pierwszej rezerwacji.", ru: "Stundello ты настраиваешь сам прямо в приложении. Это так быстро, что демо бронировать не нужно. Если хочешь, настроим вместе с тобой, без платы за настройку. По гарантии год вносим твои пожелания прямо в приложение, если они подходят твоей отрасли. Оплачивается один раз при первом заказе." },
  gSelbst: { de: "Selbst eingerichtet, ohne Demo-Termin", en: "Set up by yourself, no demo call", pl: "Wdrożenie samodzielne, bez demo", ru: "Настройка самостоятельно, без демо" },
  rH: { de: "So rechnen wir.", en: "How we count.", pl: "Jak liczymy.", ru: "Как мы считаем." },
  r1h: { de: "Nur wer im Einsatz arbeitet", en: "Only people working on site", pl: "Tylko osoby w terenie", ru: "Только те, кто на объектах" },
  r1: { de: "Inhaber, Disposition und eingeladene Kunden zählen nie. Stundello zählt selbst, du meldest nichts.", en: "Owners, dispatch and invited clients never count. Stundello counts by itself, you report nothing.", pl: "Właściciel, dyspozycja i zaproszeni klienci nigdy się nie liczą. Stundello liczy samo.", ru: "Владельцы, диспетчеры и приглашённые клиенты не считаются. Stundello считает само." },
  r2h: { de: "Günstiger ab dem {n}.", en: "Cheaper from no. {n}", pl: "Taniej od {n}.", ru: "Дешевле с {n}-го" },
  r2: { de: "Ab dem {n}. Mitarbeiter kostet Plus {a} und Ultra {b} je Mitarbeiter.", en: "From employee no. {n}, Plus costs {a} and Ultra {b} per employee.", pl: "Od {n}. pracownika Plus kosztuje {a}, a Ultra {b} za osobę.", ru: "С {n}-го сотрудника Plus стоит {a}, Ultra {b} за человека." },
  r3h: { de: "Ein klarer Mindestpreis", en: "One clear minimum", pl: "Jasna cena minimalna", ru: "Понятный минимум" },
  r3: { de: "Plus ab {a}, Ultra ab {b} im Monat. Jährlich zahlst du {m} statt 12 Monate.", en: "Plus from {a}, Ultra from {b} per month. Yearly you pay {m} instead of 12 months.", pl: "Plus od {a}, Ultra od {b} miesięcznie. Rocznie płacisz za {m} zamiast 12 miesięcy.", ru: "Plus от {a}, Ultra от {b} в месяц. За год платишь {m} месяцев вместо 12." },
};

const IDS: TarifId[] = ["free", "team", "ultra"];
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
    <div className="ps">
      <div className="ps-steuer">
        <label className="ps-regler">
          <span className="ps-frage">{tx("wie")}</span>
          <span className="ps-zahl" aria-live="polite">{n}</span>
          <input
            type="range"
            min={1}
            max={MAX}
            value={n}
            onChange={(e) => setN(Number(e.target.value))}
            style={{ ["--p" as string]: `${((n - 1) / (MAX - 1)) * 100}%` }}
            aria-label={tx("wie")}
          />
        </label>
        <div className="ps-zyklus" role="radiogroup" aria-label={t("site.preise.cycle")}>
          <button type="button" role="radio" aria-checked={!jahr} className={!jahr ? "is-on" : ""} onClick={() => setJahr(false)}>{t("site.preise.monthly")}</button>
          <button type="button" role="radio" aria-checked={jahr} className={jahr ? "is-on" : ""} onClick={() => setJahr(true)}>
            {t("site.preise.yearly")} <em>{t("site.preise.free2", { n: gratis })}</em>
          </button>
        </div>
      </div>

      <div className="ps-karten">
        {IDS.map((id) => {
          const def = TARIFE[id];
          const top = id === "team";
          return (
            <article key={id} className={`ps-karte is-${id}${top ? " is-top" : ""}`}>
              <div className="ps-kopf">
                <h3>{def.name}</h3>
                {top && <span className="ps-chip">{t("site.preise.popular")}</span>}
                {id === "ultra" && <span className="ps-chip">{tx("ultraChip")}</span>}
              </div>
              <p className="ps-claim">{lang === "de" ? def.claim : t(`site.tarif.${id}.claim`)}</p>
              <p className="ps-preis">
                <b>{id === "free" ? "0 €" : euro(preisKopf(id))}</b>
                <span>{id === "free" ? tx("frei") : `${tx("pro")}${jahr ? `, ${tx("jahrHin")}` : ""}`}</span>
              </p>
              <p className={`ps-summe${id === "free" ? " is-leer" : ""}`}>
                {id === "free" ? (
                  <span>&nbsp;</span>
                ) : (
                  <>
                    <span>{n <= bisFest(id) ? tx("fest", { n: bisFest(id) }) : tx("bei", { n })}</span>
                    <b>{euro(summe(id))} <small>{tx("monat")}</small></b>
                  </>
                )}
              </p>
              <Link
                href={id === "free" ? "/register?von=preise" : `/register?von=preise&tarif=${id}`}
                className={`ps-cta${top ? " is-hell" : ""}`}
              >
                {id === "free" ? tx("start") : tx("waehle", { n: def.name })}
              </Link>
              <ul className="ps-liste">
                {merkmale(id).map((m) => (
                  <li key={m}>
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden><path d="M3.5 8.5 6.5 11.5 12.5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
      <p className="ps-netto">{tx("netto")}</p>

      <section className="ps-garantie">
        <div className="ps-gar-tx">
          <h2>{tx("gH", { g: euro(GARANTIE_EUR), m: GARANTIE_MONATE })}</h2>
          <p>{tx("gT")}</p>
        </div>
        <ul className="ps-gar-li">
          <li><svg viewBox="0 0 12 12" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>{tx("gSelbst")}</li>
          {[1, 2, 3].map((n) => (
            <li key={n}><svg viewBox="0 0 12 12" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>{t(`site.garantie.${n}t`)}</li>
          ))}
        </ul>
      </section>

      <section ref={rRef} className={`ps-regeln${rSeen ? " is-sicht" : ""}`}>
        <h2>{tx("rH")}</h2>
        <div className="ps-r3">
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
