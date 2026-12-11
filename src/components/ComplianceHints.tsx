"use client";

import { useEffect, useState } from "react";

type Flag = "break-too-short" | "over-10h" | "rest-under-11h";
type FlagDay = {
  date: string;
  flags: Flag[];
  netMinutes: number;
  stampedBreakMinutes: number;
  requiredBreakMinutes: number;
};
type Person = { email: string; name: string; days: FlagDay[] };

const FLAG_LABEL: Record<Flag, string> = {
  "break-too-short": "Pause zu kurz",
  "over-10h": "Über 10 Std. gearbeitet",
  "rest-under-11h": "Ruhezeit zu kurz",
};

function flagText(day: FlagDay, flag: Flag): string {
  if (flag === "break-too-short") {
    return `Pause zu kurz (${day.stampedBreakMinutes} von ${day.requiredBreakMinutes} Min.)`;
  }
  if (flag === "over-10h") {
    return `Über 10 Std. gearbeitet (${Math.floor(day.netMinutes / 60)}:${String(day.netMinutes % 60).padStart(2, "0")} Std.)`;
  }
  return FLAG_LABEL[flag];
}

/**
 * ArbZG-Hinweise im Admin-Bereich: Zeigt je Person die Tage des
 * laufenden Monats mit Pausen-/Ruhezeit-Auffälligkeiten (echte
 * Auswertung aus lib/terms über /api/admin/compliance). Erscheint
 * NUR, wenn es Hinweise gibt — sonst bleibt die Ansicht ruhig.
 * Hinweise, keine Rechtsberatung.
 */
export default function ComplianceHints() {
  const [people, setPeople] = useState<Person[]>([]);
  const [restHours, setRestHours] = useState(11);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/admin/compliance", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const d = await res.json();
      setPeople((d.people || []) as Person[]);
      if (typeof d.restHours === "number") setRestHours(d.restHours);
    })();
  }, []);

  if (people.length === 0) return null;
  const totalDays = people.reduce((s, p) => s + p.days.length, 0);

  return (
    <section className="mt-6 rounded-card bg-white p-5 card-soft" aria-label="Arbeitszeit-Hinweise">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-section font-bold tracking-tight">Arbeitszeit-Hinweise</h3>
        <span className="shrink-0 rounded-full bg-pause/15 px-2.5 py-1 text-[12px] font-bold text-pause">
          {totalDays} {totalDays === 1 ? "Tag" : "Tage"}
        </span>
      </div>
      <p className="mt-1 text-[13.5px] font-medium leading-snug text-soft">
        Automatische Prüfung nach Arbeitszeitgesetz (Pausen, Höchstarbeitszeit, {restHours} Std. Ruhezeit) — Hinweise, keine Rechtsberatung.
      </p>
      <ul className="mt-3 flex flex-col gap-2.5">
        {people.map((p) => (
          <li key={p.email} className="rounded-[16px] bg-fill px-4 py-3">
            <p className="text-[14.5px] font-bold tracking-tight">{p.name}</p>
            <ul className="mt-1.5 flex flex-col gap-1">
              {p.days.slice(0, 6).map((d) => (
                <li key={d.date} className="flex flex-wrap items-baseline gap-x-2 text-[13.5px] font-medium text-soft">
                  <span className="font-bold tabular-nums text-ink">
                    {new Date(`${d.date}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}
                  </span>
                  <span>{d.flags.map((f) => flagText(d, f)).join(" · ")}</span>
                </li>
              ))}
              {p.days.length > 6 && (
                <li className="text-[13px] font-medium text-faint">+ {p.days.length - 6} weitere Tage</li>
              )}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
