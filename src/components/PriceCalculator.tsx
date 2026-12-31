"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { STAFFEL_AB, TARIFE, einstieg, euro, monatspreis, proKopf } from "@/lib/tarif";
import { useT } from "@/lib/i18n/client";

const MAX = 120;

/**
 * Preis-Rechner (Anweisung „Preis pro Mitarbeiter", 13.12.2026):
 * Schieberegler Mitarbeiterzahl → Monatspreis je Tarif, live aus
 * lib/tarif.ts gerechnet (eine Quelle der Wahrheit). Keine
 * Werbe-Behauptung ohne Zahl dahinter.
 */
export default function PriceCalculator({ start = 15, compact = false }: { start?: number; compact?: boolean }) {
  const [n, setN] = useState(start);
  const id = useId();
  const { t } = useT();
  const plus = monatspreis("team", n);
  const ultra = monatspreis("ultra", n);
  const pct = ((n - 1) / (MAX - 1)) * 100;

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
        max={MAX}
        value={n}
        onChange={(e) => setN(Number(e.target.value))}
        className="price-range mt-6 w-full"
        style={{ ["--p" as string]: `${pct}%` }}
        aria-valuetext={t("site.calc.valuetext", { n })}
      />
      <div className={`mt-8 grid gap-3 ${compact ? "sm:grid-cols-2" : "md:grid-cols-2"}`}>
        {([["team", plus], ["ultra", ultra]] as const).map(([tid, preis]) => (
          <div key={tid} className="rounded-[22px] bg-paper p-6">
            <p className="site-h3">Stundello {TARIFE[tid].name}</p>
            <p className="mt-3 flex items-baseline gap-2">
              <span className="text-[44px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">{euro(preis)}</span>
              <span className="site-t">{t("site.calc.month")}</span>
            </p>
            <p className="site-t mt-3">
              {preis === einstieg(tid)
                ? t("site.calc.min", { p: euro(proKopf(tid) ?? 0) })
                : `${t("site.calc.per", { p: euro(proKopf(tid) ?? 0) })}${n >= STAFFEL_AB ? t("site.calc.staffel", { n: STAFFEL_AB }) : ""}`}
            </p>
          </div>
        ))}
      </div>
      {!compact && (
        <Link prefetch={false} href={`/register?von=preise`} className="site-btn mt-8 inline-flex h-11 items-center rounded-full px-6 text-[15px] font-semibold">
          {t("site.cta.start")}
        </Link>
      )}
    </div>
  );
}

/** Monatspreise bei 5 / 15 / 50 Mitarbeitern (aus lib/tarif.ts). */
export function PriceCompareTable() {
  const { t } = useT();
  const rows = [5, 15, 50];
  return (
    <div className="site-keep overflow-x-auto rounded-card bg-fill p-2 sm:p-4">
      <table className="w-full min-w-[420px] border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            {[t("site.calc.thStaff"), "Stundello Plus", "Stundello Ultra"].map((h) => (
              <th key={h} className="px-4 py-4 text-[15px] font-bold text-ink">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((n, r) => (
            <tr key={n} className={r % 2 === 0 ? "bg-paper/70" : ""}>
              <td className="rounded-l-2xl px-4 py-4 text-[17px] font-bold tabular-nums">{n}</td>
              <td className="px-4 py-4 text-[17px] font-bold tabular-nums">{euro(monatspreis("team", n))}</td>
              <td className="rounded-r-2xl px-4 py-4 text-[17px] font-bold tabular-nums">{euro(monatspreis("ultra", n))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
