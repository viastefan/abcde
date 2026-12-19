"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { EINRICHTUNG_EUR, JAHR_BEZAHLTE_MONATE, TARIFE, einstieg, euro, jahresProMonat, proKopf } from "@/lib/tarif";
import { useT } from "@/lib/i18n/client";

/**
 * Tarif-Karten mit Monat/Jahr-Schalter (Stefan, 14.12.2026, 01:35 Uhr,
 * Vorbild festag.app): ein Pillen-Schalter mit gleitendem Daumen, die
 * Preise zählen beim Wechsel weich um. Jährlich = 12 Monate nutzen,
 * JAHR_BEZAHLTE_MONATE bezahlen. Gezeigt wird der Preis je Mitarbeiter.
 */
type Cycle = "monat" | "jahr";

export default function PriceCards() {
  const { t } = useT();
  const [cycle, setCycle] = useState<Cycle>("monat");
  const wrap = useRef<HTMLDivElement | null>(null);
  const btns = useRef<Record<Cycle, HTMLButtonElement | null>>({ monat: null, jahr: null });
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const b = btns.current[cycle];
    if (b) setThumb({ x: b.offsetLeft, w: b.offsetWidth });
  }, [cycle]);
  const yearly = cycle === "jahr";
  const gratis = 12 - JAHR_BEZAHLTE_MONATE;

  const price = (id: "team" | "ultra") => {
    const voll = proKopf(id) ?? 0;
    return yearly ? { now: jahresProMonat(voll), was: voll } : { now: voll, was: 0 };
  };

  return (
    <section className="mt-20 sm:mt-28">
      <div className="pc-switch-row">
        <div ref={wrap} className="pc-switch" role="radiogroup" aria-label={t("site.preise.cycle")}>
          {thumb && <span className="pc-thumb" style={{ transform: `translateX(${thumb.x}px)`, width: thumb.w }} aria-hidden />}
          {(["monat", "jahr"] as const).map((c) => (
            <button
              key={c}
              ref={(el) => {
                btns.current[c] = el;
              }}
              type="button"
              role="radio"
              aria-checked={cycle === c}
              onClick={() => setCycle(c)}
              className={`pc-sw ${cycle === c ? "is-on" : ""}`}
            >
              {c === "monat" ? t("site.preise.monthly") : t("site.preise.yearly")}
              {c === "jahr" && <span className="pc-save">{t("site.preise.free2", { n: gratis })}</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-3 lg:items-stretch">
        {(["free", "team", "ultra"] as const).map((id) => {
          const p = id === "free" ? null : price(id);
          return (
            <article key={id} className={`pc-card pc-${id} site-keep`}>
              <div className="flex items-center justify-between gap-3">
                <p className="site-h3">{id === "free" ? "Free" : `Stundello ${TARIFE[id].name}`}</p>
                {id === "team" && <span className="pc-pop">{t("site.preise.popular")}</span>}
              </div>
              {id !== "free" && yearly ? (
                <p className="pc-deal mt-4 inline-flex h-8 items-center self-start rounded-full px-3 text-[14px] font-bold">
                  {t("site.preise.free2", { n: gratis })}
                </p>
              ) : null}
              <p className="mt-4 flex items-baseline gap-2.5">
                <span key={`${id}-${cycle}`} className="pc-num">
                  {p ? euro(p.now) : "0 €"}
                </span>
                {p && p.was > 0 && <span className="text-[20px] font-bold text-soft line-through decoration-2">{euro(p.was)}</span>}
              </p>
              <p className="site-t mt-3">
                {id === "free"
                  ? t("site.tarif.free.claim")
                  : yearly
                    ? t("site.preise.yearLine", { m: euro(einstieg(id) * JAHR_BEZAHLTE_MONATE) })
                    : t("site.preise.monthLine", { m: euro(einstieg(id)) })}
              </p>
              {id !== "free" && (
                <p className="mt-3 text-[16px] font-bold">{t("site.preise.setup", { p: euro(EINRICHTUNG_EUR[id]) })}</p>
              )}
              <ul className="mt-8 flex flex-col gap-3">
                {TARIFE[id].features.map((f, i) => (
                  <li key={f} className="flex items-start gap-3 text-[17px] font-semibold leading-[1.4]">
                    <span className="pc-tick mt-[3px] flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M4 12.5l5 5L20 6.5" />
                      </svg>
                    </span>
                    {t(`site.tarif.${id}.f${i}`)}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </section>
  );
}
