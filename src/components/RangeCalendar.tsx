"use client";

import { useState } from "react";
import { dayNote } from "@/lib/holidays";
import { useT } from "@/lib/i18n/client";

/**
 * Zeitraum antippen: erster Tag, letzter Tag (Stefan, 15.12.2026). Feiertage
 * tragen einen Punkt, eigene Abwesenheiten sind getönt. Wie `RangeCalendar` in der App.
 */
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function RangeCalendar({ from, to, onChange, busy = [], min }: { from: string; to: string; onChange: (from: string, to: string) => void; busy?: { from: string; to: string }[]; min?: string }) {
  const { t, locale } = useT();
  const [month, setMonth] = useState(() => {
    const d = from ? new Date(`${from}T12:00:00`) : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1, 12);
  });
  const today = key(new Date());
  const lead = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const days = Array.from({ length: count }, (_, i) => key(new Date(month.getFullYear(), month.getMonth(), i + 1, 12)));
  const end = to || from;
  const step = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1, 12));
  const tap = (d: string) => (!from || to !== from || d < from ? onChange(d, d) : onChange(from, d));
  const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i, 12).toLocaleDateString(locale, { weekday: "short" }).replace(".", ""));
  return (
    <div className="rc">
      <div className="rc-head">
        <b>{month.toLocaleDateString(locale, { month: "long", year: "numeric" })}</b>
        <button type="button" onClick={() => step(-1)} aria-label={t("rc.prev")}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg></button>
        <button type="button" onClick={() => step(1)} aria-label={t("rc.next")}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg></button>
      </div>
      <div className="rc-grid" key={key(month)}>
        {names.map((n) => <span key={n} className="rc-n" aria-hidden>{n}</span>)}
        {days.map((d, i) => {
          const hol = dayNote(d);
          const on = Boolean(from) && d >= from && d <= end;
          const cls = [on && "is-on", on && d === from && "is-a", on && d === end && "is-b", d === today && "is-today", hol?.holiday && "is-hol", (i + lead) % 7 > 4 && "is-we", busy.some((b) => d >= b.from && d <= b.to) && "is-busy"].filter(Boolean).join(" ");
          return (
            <button key={d} type="button" className={cls} style={i === 0 ? { gridColumnStart: lead + 1 } : undefined} disabled={Boolean(min) && d < min!} aria-pressed={on} aria-label={`${new Date(`${d}T12:00:00`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}${hol ? `, ${hol.name}` : ""}`} title={hol?.name} onClick={() => tap(d)}>
              <i>{i + 1}</i>
            </button>
          );
        })}
      </div>
    </div>
  );
}
