"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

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
  const { t } = useT();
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
    { key: "company", done: hasCompany, target: "start-firma", icon: <><path d="M4 21V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v15" /><path d="M15 10h3a2 2 0 0 1 2 2v9" /><path d="M2 21h20M8 8h3M8 12h3M8 16h3" /></> },
    { key: "site", done: sitesCount >= 1, target: "start-objekte", icon: <><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.6" /></> },
    { key: "plan", done: (planCount ?? 0) >= 1, target: "start-plaene", icon: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M8 3v4M16 3v4M3.5 10h17M8.5 15l2.2 2.2 4.5-4.6" /></> },
    { key: "team", done: memberCount >= 2, target: "start-firma", icon: <><circle cx="9" cy="8.5" r="3.3" /><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0M16 5.4a3.3 3.3 0 0 1 0 6.2M17.8 14.6A6.2 6.2 0 0 1 21.2 20" /></> },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  const scrollTo = (id: string) => {
    // Die Ziele liegen auf eigenen Seiten der Leitung: erst dorthin wechseln, dann hinscrollen.
    const view = id === "start-plaene" ? "plan" : "firma";
    for (const name of ["schifta:team-view", "schifta:team-view-now"]) window.dispatchEvent(new CustomEvent(name, { detail: view }));
    window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  };

  const next = steps.find((s) => !s.done)?.key;
  return (
    <section className="ost" aria-label={t("os.start")}>
      <div className="ost-top">
        <h3>{t("os.start")}</h3>
        <span>{t("os.of", { n: doneCount, total: steps.length })}</span>
      </div>
      <div className="ost-bar" aria-hidden><i style={{ width: `${(doneCount / steps.length) * 100}%` }} /></div>
      <ul className="ost-grid">
        {steps.map((s) => (
          <li key={s.key} className={s.done ? "is-done" : s.key === next ? "is-next" : ""}>
            <button type="button" onClick={() => scrollTo(s.target)} disabled={s.done}>
              <span className="ost-ic" aria-hidden>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{s.icon}</svg>
              </span>
              <b>{t(`os.${s.key}`)}</b>
              <small>{t(`os.${s.key}Hint`)}</small>
              <span className="ost-state">
                {s.done ? (
                  <><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12.5l5 5L20 6.5" /></svg>{t("os.done")}</>
                ) : (
                  <>{t(s.key === next ? "os.now" : "os.later")}<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg></>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
