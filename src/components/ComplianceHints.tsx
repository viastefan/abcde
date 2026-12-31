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

function flagText(day: FlagDay, flag: Flag, dayMax: number): string {
  if (flag === "break-too-short") {
    return `Pause zu kurz (${day.stampedBreakMinutes} von ${day.requiredBreakMinutes} Min.)`;
  }
  if (flag === "over-10h") {
    return `Über ${String(dayMax).replace(".", ",")} Std. gearbeitet (${Math.floor(day.netMinutes / 60)}:${String(day.netMinutes % 60).padStart(2, "0")} Std.)`;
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
  const [dayMax, setDayMax] = useState(10);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/admin/compliance", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const d = await res.json();
      setPeople((d.people || []) as Person[]);
      if (typeof d.restHours === "number") setRestHours(d.restHours);
      if (typeof d.dayMax === "number") setDayMax(d.dayMax);
    })();
  }, []);

  if (people.length === 0) return null;
  const totalDays = people.reduce((s, p) => s + p.days.length, 0);

  return (
    <section className="hrs mt-6" aria-label="Arbeitszeit-Hinweise">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="hrs-title">Arbeitszeit</h3>
        <span className="text-[14px] font-semibold text-soft">
          {totalDays} {totalDays === 1 ? "Tag" : "Tage"} prüfen
        </span>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {people.map((p) => (
          <li key={p.email} className="hrs-ch">
            <p className="text-[15px] font-bold">{p.name}</p>
            <ul className="mt-1.5 flex flex-col gap-1">
              {p.days.slice(0, 3).map((d) => (
                <li key={d.date} className="flex gap-3 text-[14px] text-soft">
                  <span className="w-16 shrink-0 whitespace-nowrap font-semibold tabular-nums text-ink">
                    {new Date(`${d.date}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}
                  </span>
                  <span className="min-w-0">{d.flags.map((f) => flagText(d, f, dayMax)).join(", ")}</span>
                </li>
              ))}
              {p.days.length > 3 && <li className="text-[14px] text-faint">und {p.days.length - 3} weitere</li>}
            </ul>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[14px] text-faint">Nach Arbeitszeitgesetz geprüft, keine Rechtsberatung.</p>
    </section>
  );
}
