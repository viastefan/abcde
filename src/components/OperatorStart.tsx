"use client";

import { useEffect, useState } from "react";

/**
 * Betreiber-Start: der geführte Weg für einen neuen Betreiber (Admin),
 * der Stundello für seine eigene Reinigungsfirma nutzt — vier Schritte
 * von der Firma bis zum eingeladenen Team. Die Karte zeigt ehrlich,
 * was schon steht und was noch fehlt, und springt per Tipp zur
 * passenden Stelle in diesem Bereich. Sobald alles steht, ist sie weg.
 */
export default function OperatorStart({
  companyLoaded,
  hasCompany,
  sitesCount,
  memberCount,
}: {
  companyLoaded: boolean;
  hasCompany: boolean;
  sitesCount: number;
  memberCount: number;
}) {
  const [planCount, setPlanCount] = useState<number | null>(null);

  useEffect(() => {
    if (!hasCompany) return;
    let alive = true;
    const load = async () => {
      const res = await fetch("/api/admin/plans", { cache: "no-store" }).catch(() => null);
      if (alive && res?.ok) setPlanCount(((await res.json()).plans || []).length);
    };
    void load();
    const refresh = () => void load();
    window.addEventListener("schifta:tasks-changed", refresh);
    return () => {
      alive = false;
      window.removeEventListener("schifta:tasks-changed", refresh);
    };
  }, [hasCompany]);

  if (!companyLoaded) return null;

  const steps = [
    {
      label: "Firma anlegen",
      done: hasCompany,
      target: "start-firma",
    },
    {
      label: "Objekt anlegen",
      done: sitesCount >= 1,
      target: "start-objekte",
    },
    {
      label: "Putzplan erstellen",
      done: (planCount ?? 0) >= 1,
      target: "start-plaene",
    },
    {
      label: "Team einladen",
      done: memberCount >= 2,
      target: "start-firma",
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  const scrollTo = (id: string) => {
    // Die Ziele liegen auf eigenen Seiten der Leitung: erst dorthin wechseln, dann hinscrollen.
    const view = id === "start-plaene" ? "plan" : "firma";
    for (const name of ["schifta:team-view", "schifta:team-view-now"]) window.dispatchEvent(new CustomEvent(name, { detail: view }));
    window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  };

  return (
    <div className="mt-6 rounded-card p-5 ring-1 ring-line">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-semibold tracking-tight">Start</h3>
        <span className="shrink-0 text-[14px] font-semibold tabular-nums text-faint">
          {doneCount} von {steps.length}
        </span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-fill">
        <div
          className="h-full rounded-full bg-ink transition-all"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>
      <ul className="mt-4 flex flex-col">
        {steps.map((s, i) => (
          <li key={s.label} className=" py-3 last:border-b-0">
            <button
              onClick={() => scrollTo(s.target)}
              disabled={s.done}
              className="flex w-full items-center gap-3 text-left disabled:cursor-default"
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  s.done ? "bg-live text-white" : "bg-fill text-soft"
                }`}
                aria-hidden
              >
                {s.done ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 12.5l5 5L20 6.5" />
                  </svg>
                ) : (
                  i + 1
                )}
              </span>
              <span className="min-w-0">
                <span className={`block text-[15px] font-semibold tracking-tight ${s.done ? "text-faint line-through" : ""}`}>
                  {s.label}
                </span>
              </span>
              {!s.done && (
                <span className="ml-auto shrink-0 text-[14px] font-semibold text-soft">›</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
