"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { prefersReducedMotion, useInView } from "./useInView";

/**
 * Live-Ausschnitt „Aufgaben im Objekt“ — die Checkliste einer Schicht
 * (Aufgaben-Ansicht der App): antippen hakt ab, der Ring füllt sich.
 * Solange niemand tippt, hakt die Demo die ersten zwei Punkte selbst ab.
 */
const ITEMS = ["a", "b", "c", "d", "e"] as const;

export default function LiveChecklist() {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLDivElement>(0.4);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const touched = useRef(false);

  useEffect(() => {
    if (!visible || touched.current || prefersReducedMotion()) return;
    const timers = [
      window.setTimeout(() => !touched.current && setDone((d) => ({ ...d, a: true })), 900),
      window.setTimeout(() => !touched.current && setDone((d) => ({ ...d, b: true })), 1900),
    ];
    return () => timers.forEach((x) => window.clearTimeout(x));
  }, [visible]);

  const count = ITEMS.filter((k) => done[k]).length;
  const all = count === ITEMS.length;
  const r = 19;
  const c = 2 * Math.PI * r;

  return (
    <div ref={ref} className="lv-phone">
      <div className="lv-card rounded-[30px] p-5">
        <div className="flex items-center gap-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-[19px] font-extrabold tracking-[-0.03em]">{t("site.live.check.title")}</p>
            <p className="mt-0.5 text-[14px] font-semibold text-soft">{t("site.live.check.sub")}</p>
          </div>
          <span className="lv-ring" aria-label={t("site.live.check.count", { n: count, total: ITEMS.length })}>
            <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden>
              <circle cx="24" cy="24" r={r} className="lv-ring-track" />
              <circle
                cx="24"
                cy="24"
                r={r}
                className="lv-ring-fill"
                strokeDasharray={c}
                strokeDashoffset={c * (1 - count / ITEMS.length)}
              />
            </svg>
            <span className="lv-ring-n tabular-nums">{count}</span>
          </span>
        </div>
        <ul className="mt-4 flex flex-col gap-1.5">
          {ITEMS.map((k) => {
            const on = !!done[k];
            return (
              <li key={k}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    touched.current = true;
                    setDone((d) => ({ ...d, [k]: !d[k] }));
                  }}
                  className={`lv-task ${on ? "is-done" : ""}`}
                >
                  <span className="lv-box" aria-hidden>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                  <span className="lv-task-t">{t(`site.live.check.${k}`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className={`lv-done ${all ? "is-on" : ""}`} aria-live="polite">
          {all && (
            <p className="lv-fertig"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 8.6 6.4 12 13 4.6" /></svg>{t("site.live.check.all")}</p>
          )}
        </div>
      </div>
      <p className="lv-hint">{t("site.live.tap")}</p>
    </div>
  );
}
