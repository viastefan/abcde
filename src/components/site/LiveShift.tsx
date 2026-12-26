"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useInView } from "./useInView";
import TickDigits from "../TickDigits";

/**
 * Live-Ausschnitt „Schicht läuft“ — nachgebaut aus Clock.tsx
 * (shift-glass, Zeit groß, runde Pause-Taste, Beenden). Demo-Daten,
 * kein Server: die Uhr tickt nur, solange der Ausschnitt sichtbar ist.
 */
type State = "running" | "paused" | "ended";

const START_SECONDS = 2 * 3600 + 14 * 60 + 37;

function fmt(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function LiveShift() {
  const { t, locale } = useT();
  const { ref, visible } = useInView<HTMLDivElement>(0.3);
  const [state, setState] = useState<State>("running");
  const [work, setWork] = useState(START_SECONDS);
  const [pause, setPause] = useState(0);

  useEffect(() => {
    if (!visible || state === "ended") return;
    const id = window.setInterval(() => {
      if (state === "running") setWork((w) => w + 1);
      else setPause((p) => p + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [visible, state]);

  const hours = (work / 3600).toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });

  return (
    <div ref={ref} className="lv-phone">
      <div className={`shift-glass relative overflow-hidden rounded-[34px] ${state === "running" ? "is-running" : state === "paused" ? "is-paused" : ""}`}>
        <div className="lv-map relative m-2 mb-0 overflow-hidden rounded-[26px]" aria-hidden>
          <svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice" className="lv-map-svg">
            <path d="M-10 110 C 60 90, 120 120, 190 84 S 300 40, 340 52" className="lv-road lv-road-main" />
            <path d="M40 -10 C 60 40, 70 90, 52 170" className="lv-road" />
            <path d="M230 -10 C 220 50, 250 100, 238 170" className="lv-road" />
            <path d="M-10 40 C 80 46, 160 30, 340 20" className="lv-road" />
            <rect x="96" y="20" width="58" height="40" rx="8" className="lv-block" />
            <rect x="262" y="76" width="50" height="46" rx="8" className="lv-block" />
            <rect x="70" y="122" width="70" height="30" rx="8" className="lv-block" />
          </svg>
          <span className="lv-pin">
            <span className={`shift-dot ${state === "running" ? "is-running" : state === "paused" ? "is-paused" : ""}`} />
          </span>
          <span className="lv-map-chip">{t("site.live.shift.place")}</span>
        </div>

        <div className="px-6 pb-6 pt-5">
          {state !== "ended" ? (
            <>
              <div className="flex items-center gap-3">
                <span className="lv-faces" aria-hidden>
                  <span className="lv-face" style={{ background: "#0a1329" }}>A</span>
                  <span className="lv-face" style={{ background: "#f9f5ee", color: "#0b152d" }}>J</span>
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="text-[15px] font-semibold text-ink">{t("site.live.shift.with")}</p>
                  <p className="lv-live-text mt-0.5 text-[14px] font-semibold">
                    {state === "paused" ? t("site.live.shift.onBreak") : t("site.live.shift.working")}
                  </p>
                </div>
              </div>
              <p className="lv-timer mt-5 font-display font-extrabold leading-none" aria-live="off">
                <TickDigits value={fmt(state === "paused" ? pause : work)} />
              </p>
              <div className="mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (state === "running") {
                      setPause(0);
                      setState("paused");
                    } else setState("running");
                  }}
                  aria-label={state === "paused" ? t("site.live.shift.resume") : t("site.live.shift.pause")}
                  className="shift-round shift-round-glass"
                >
                  {state === "paused" ? (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.5v13l11-6.5z" /></svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                      <rect x="6" y="5" width="4" height="14" rx="1.4" />
                      <rect x="14" y="5" width="4" height="14" rx="1.4" />
                    </svg>
                  )}
                </button>
                <button type="button" onClick={() => setState("ended")} className="shift-end ml-auto">
                  <span className="shift-end-icon" aria-hidden>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="3" /></svg>
                  </span>
                  {t("site.live.shift.end")}
                </button>
              </div>
            </>
          ) : (
            <div className="lv-swap flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="lv-timer-s font-display font-extrabold leading-none tabular-nums">{t("site.live.shift.hours", { h: hours })}</p>
                <p className="mt-1.5 text-[15px] font-medium text-soft">{t("site.live.shift.saved")}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWork(0);
                  setPause(0);
                  setState("running");
                }}
                aria-label={t("site.live.shift.start")}
                className="shift-start"
              >
                <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8.5 5.2v13.6L19.5 12z" /></svg>
              </button>
            </div>
          )}
        </div>
      </div>
      <p className="lv-hint">{t("site.live.tap")}</p>
    </div>
  );
}
