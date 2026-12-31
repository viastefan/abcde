"use client";

import { useEffect, useState } from "react";

/**
 * Verdienst im Dashboard (Stefan, 14.12.2026): Mitarbeiter sehen ihren
 * Monatsverdienst mit Aufschlüsselung, die Leitung die Löhne je Person.
 * Zahlen kommen aus /api/wages/summary (gleiche Rechnung wie der
 * Lohn-Export, nur freigegebene Schichten).
 */
type Row = {
  email: string;
  name: string;
  hourlyRate: number | null;
  minutes: number;
  nightMinutes: number;
  sundayMinutes: number;
  holidayMinutes: number;
  baseAmount: number | null;
  nightAmount: number | null;
  earlyMinutes?: number;
  earlyAmount?: number | null;
  sundayAmount: number | null;
  holidayAmount: number | null;
  totalAmount: number | null;
  bonusPct?: number;
  bonusAmount?: number | null;
  freeDays?: number;
  shiftsApproved: number;
  shiftsOpen: number;
};
type Data = { role: "lead" | "member"; month: string; rows: Row[] };

const euro = (v: number) => v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const hrs = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
};
const monthName = (m: string) =>
  new Date(`${m}-01T12:00:00`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });

function Lines({ r }: { r: Row }) {
  const items: [string, string][] = [];
  if (r.baseAmount !== null) items.push([`Arbeitszeit ${hrs(r.minutes)}`, euro(r.baseAmount)]);
  if (r.nightMinutes > 0 && r.nightAmount !== null) items.push([`Nachtzuschlag ${hrs(r.nightMinutes)}`, euro(r.nightAmount)]);
  if ((r.earlyMinutes || 0) > 0 && r.earlyAmount) items.push([`Frühzuschlag ${hrs(r.earlyMinutes || 0)}`, euro(r.earlyAmount)]);
  if (r.sundayMinutes > 0 && r.sundayAmount !== null) items.push([`Sonntagszuschlag ${hrs(r.sundayMinutes)}`, euro(r.sundayAmount)]);
  if (r.holidayMinutes > 0 && r.holidayAmount !== null) items.push([`Feiertagszuschlag ${hrs(r.holidayMinutes)}`, euro(r.holidayAmount)]);
  if (r.bonusAmount && r.bonusPct) items.push([`Bonus ${String(r.bonusPct).replace(".", ",")} %`, euro(r.bonusAmount)]);
  if (r.freeDays) items.push([r.freeDays === 1 ? "Bonus: ein freier Tag" : `Bonus: ${r.freeDays} freie Tage`, "geschenkt"]);
  if (!items.length) return null;
  return (
    <dl className="mt-3 space-y-1.5 text-[15px]">
      {items.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-3">
          <dt className="text-soft">{k}</dt>
          <dd className="font-semibold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** `page`: Lohn-Übersicht im Admin-Bereich „Löhne" (Leitung). `hideForLead`:
 *  im Dashboard zeigt die Leitung die Löhne nicht mehr, sie stehen im Admin. */
export default function EarningsCard({ page = false, hideForLead = false }: { page?: boolean; hideForLead?: boolean } = {}) {
  const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/wages/summary", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d && setData(d as Data))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!data || data.rows.length === 0) {
    return page && data ? <p className="mt-6 text-[15px] text-soft">Noch keine Zeiten in diesem Monat.</p> : null;
  }
  if (hideForLead && data.role !== "member") return null;

  if (data.role === "member") {
    const r = data.rows[0];
    if (r.hourlyRate === null) return null;
    return (
      <section className="mt-6 rounded-card bg-white p-5 card-soft" aria-label="Verdienst">
        <h2 className="text-[22px] font-extrabold leading-tight tracking-tight">
          Verdienst {monthName(data.month)}. <span className="text-soft">{euro(r.totalAmount ?? 0)}.</span>
        </h2>
        <Lines r={r} />
        <p className="mt-3 text-[14px] text-soft">
          {euro(r.hourlyRate)} pro Stunde{r.shiftsOpen > 0 ? `, ${r.shiftsOpen} Schicht${r.shiftsOpen === 1 ? "" : "en"} noch nicht freigegeben` : ""}.
        </p>
      </section>
    );
  }

  const total = data.rows.reduce((t, r) => t + (r.totalAmount ?? 0), 0);
  return (
    <section className={`mt-6 rounded-card bg-white p-5 card-soft ${page ? "ld-page" : ""}`} aria-label="Löhne">
      <h2 className="text-[22px] font-extrabold leading-tight tracking-tight">
        Löhne {monthName(data.month)}. <span className="text-soft">{euro(total)}.</span>
      </h2>
      {page && <p className="mt-1 text-[14px] text-soft">{data.rows.length} Personen · Tippe auf einen Namen für Zuschläge und Boni.</p>}
      <ul className="mt-3">
        {data.rows.map((r) => (
          <li key={r.email}>
            <button
              type="button"
              onClick={() => setOpen(open === r.email ? null : r.email)}
              aria-expanded={open === r.email}
              className="flex w-full items-center justify-between gap-3 py-3 text-left"
            >
              <span className="min-w-0">
                <span className="block truncate text-[16px] font-semibold">{r.name}</span>
                <span className="block text-[14px] text-soft">
                  {hrs(r.minutes)}
                  {r.hourlyRate !== null ? ` · ${euro(r.hourlyRate)}/h` : " · kein Stundenlohn"}
                </span>
              </span>
              <span className="shrink-0 text-[16px] font-bold tabular-nums">{r.totalAmount !== null ? euro(r.totalAmount) : "–"}</span>
            </button>
            {open === r.email && (
              <div className="pb-3">
                <Lines r={r} />
                {r.shiftsOpen > 0 && (
                  <p className="mt-2 text-[14px] text-soft">
                    {r.shiftsOpen} Schicht{r.shiftsOpen === 1 ? "" : "en"} noch nicht freigegeben, nicht eingerechnet.
                  </p>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
