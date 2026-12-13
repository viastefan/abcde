"use client";

import { useId, useState } from "react";
import Link from "next/link";
import {
  euro,
  monatspreis,
  ULTRA_NEUKUNDEN_RABATT_PROZENT,
  ultraAktionspreis,
  plandSchaetzung,
  PLAND_SCHAETZUNG,
  STAFFEL_AB,
  TARIFE,
  TEAM_MINDEST_EUR,
  TEAM_PREIS_EUR_PRO_PERSON,
  ULTRA_MINDEST_EUR,
  ULTRA_PREIS_EUR_PRO_PERSON,
} from "@/lib/tarif";
import { useT } from "@/lib/i18n/client";

/**
 * Preis-Rechner (Anweisung „Preis pro Mitarbeiter", 13.12.2026):
 * Schieberegler Mitarbeiterzahl → Monatspreis je Tarif, live aus
 * lib/tarif.ts gerechnet (eine Quelle der Wahrheit). Darunter, klar
 * als Schätzung gekennzeichnet, der PlanD-Vergleich aus den öffentlichen
 * Angaben. Keine Werbe-Behauptung ohne Zahl dahinter.
 */
export default function PriceCalculator({ start = 15, compact = false }: { start?: number; compact?: boolean }) {
  const [n, setN] = useState(start);
  const id = useId();
  const { t } = useT();
  const plus = monatspreis("team", n);
  const ultra = monatspreis("ultra", n, ULTRA_NEUKUNDEN_RABATT_PROZENT || 0);
  const pland = plandSchaetzung(n, true);
  const pct = ((n - 1) / (80 - 1)) * 100;

  return (
    <div className="site-keep rounded-card bg-fill p-6 sm:p-10">
      <label htmlFor={id} className="flex flex-wrap items-baseline justify-between gap-3">
        <span className="site-h3">{t("site.calc.q")}</span>
        <span className="text-[40px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">{n}</span>
      </label>
      <input
        id={id}
        type="range"
        min={1}
        max={80}
        value={n}
        onChange={(e) => setN(Number(e.target.value))}
        className="price-range mt-6 w-full"
        style={{ ["--p" as string]: `${pct}%` }}
        aria-valuetext={t("site.calc.valuetext", { n })}
      />
      <div className={`mt-8 grid gap-3 ${compact ? "sm:grid-cols-2" : "md:grid-cols-2"}`}>
        {(
          [
            ["team", plus, TEAM_PREIS_EUR_PRO_PERSON, TEAM_MINDEST_EUR],
            ["ultra", ultra, ultraAktionspreis() ?? ULTRA_PREIS_EUR_PRO_PERSON, Math.round(ULTRA_MINDEST_EUR * (100 - (ULTRA_NEUKUNDEN_RABATT_PROZENT || 0))) / 100],
          ] as const
        ).map(([tid, preis, proKopf, mindest]) => (
          <div key={tid} className="rounded-[22px] bg-paper p-6">
            <p className="site-h3">Schifta {TARIFE[tid].name}</p>
            <p className="mt-3 flex items-baseline gap-2">
              <span className="text-[44px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">{euro(preis)}</span>
              <span className="site-t">{t("site.calc.month")}</span>
            </p>
            <p className="site-t mt-3">
              {preis === mindest && n * (proKopf ?? 0) < mindest
                ? t("site.calc.min", { p: euro(proKopf ?? 0) })
                : `${t("site.calc.per", { p: euro(proKopf ?? 0) })}${n >= STAFFEL_AB ? t("site.calc.staffel", { n: STAFFEL_AB }) : ""}`}
              {tid === "ultra" && ULTRA_NEUKUNDEN_RABATT_PROZENT ? t("site.calc.neukunden", { p: ULTRA_NEUKUNDEN_RABATT_PROZENT }) : ""}
            </p>
          </div>
        ))}
      </div>
      <p className="site-t mt-6">
        {t("site.calc.pland", { n, p: euro(pland) })}
        {ultra < pland ? t("site.calc.spart", { p: euro(pland - ultra) }) : ""}
        {t("site.calc.schaetz", { d: PLAND_SCHAETZUNG.stand })}
      </p>
      {!compact && (
        <Link href={`/register?von=preise`} className="site-btn mt-8 inline-flex h-11 items-center rounded-full px-6 text-[15px] font-semibold">
          {t("site.cta.start")}
        </Link>
      )}
    </div>
  );
}

/** Vergleich bei 5 / 15 / 50 Mitarbeitern (aus lib/tarif.ts, PlanD geschätzt). */
export function PriceCompareTable() {
  const { t } = useT();
  const rows = [5, 15, 50];
  return (
    <div className="site-keep overflow-x-auto rounded-card bg-fill p-2 sm:p-4">
      <table className="w-full min-w-[560px] border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            {[t("site.calc.thStaff"), "Schifta Plus", "Schifta Ultra", "PlanD*", "PlanD + KI*"].map((h, i) => (
              <th key={h} className={`px-4 py-4 text-[15px] font-bold ${i < 3 ? "text-ink" : "text-soft"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((n, r) => (
            <tr key={n} className={r % 2 === 0 ? "bg-paper/70" : ""}>
              <td className="rounded-l-2xl px-4 py-4 text-[17px] font-bold tabular-nums">{n}</td>
              <td className="px-4 py-4 text-[17px] font-bold tabular-nums">{euro(monatspreis("team", n))}</td>
              <td className="px-4 py-4 text-[17px] font-bold tabular-nums">{euro(monatspreis("ultra", n, ULTRA_NEUKUNDEN_RABATT_PROZENT || 0))}</td>
              <td className="px-4 py-4 text-[17px] font-semibold tabular-nums text-soft">{euro(plandSchaetzung(n, false))}</td>
              <td className="rounded-r-2xl px-4 py-4 text-[17px] font-semibold tabular-nums text-soft">{euro(plandSchaetzung(n, true))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="site-t px-4 pb-3 pt-4">
        {t("site.calc.foot", { a: PLAND_SCHAETZUNG.eurProMitarbeiter, b: PLAND_SCHAETZUNG.kiAddonEur, d: PLAND_SCHAETZUNG.stand })}
      </p>
    </div>
  );
}
