"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";
import { useEscape } from "@/lib/escape";
import { serverNow } from "@/lib/servertime";
import { formatDuration, netMs, type ScheduleEntry, type Shift } from "@/lib/types";
import ObjectIcon from "./ObjectIcon";

const WHY = [["fertig", "endw.done"], ["abgebrochen", "endw.stopped"], ["abgeloest", "endw.relieved"], ["anderes", "endw.other"]] as const;
const minutes = (hm?: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(hm || ""); return m ? +m[1] * 60 + +m[2] : null; };
const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Geplante Minuten des Einsatzes, zu dem die Schicht gehört: gleicher Tag, gleiches Objekt, die nächstliegende Anfangszeit. */
function plannedMinutes(shift: Shift, plan: ScheduleEntry[]): number | null {
  const start = new Date(shift.startAt), at = start.getHours() * 60 + start.getMinutes(), place = (shift.label || "").trim().toLowerCase();
  const today = plan.filter((e) => e.date === dayOf(start));
  const same = place ? today.filter((e) => (e.label || e.title || "").trim().toLowerCase() === place) : today.length === 1 ? today : [];
  const near = [...same].sort((a, b) => Math.abs((minutes(a.startTime) ?? 0) - at) - Math.abs((minutes(b.startTime) ?? 0) - at))[0];
  const a = minutes(near?.startTime), b = minutes(near?.endTime);
  return a === null || b === null || a === b ? null : b > a ? b - a : b - a + 1440;
}

/**
 * „Schicht beenden" als Fenster in der Mitte (Stefan, 31.12.2026, 22:16). Objekt, Zeit groß, wie viel vom Geplanten das ist, zwei gleich breite
 * Tasten. Endet die Schicht viel früher als geplant (weniger als die Hälfte), fragt es kurz nach dem Grund; er geht als `earlyReason` mit.
 * iPhone: EndShiftPopup in Views/ShiftActions.swift, Android: StopDialog in TodayScreen.kt.
 */
export default function EndClock({ shift, plan, open, onEnd, onClose }: { shift: Shift | null; plan: ScheduleEntry[]; open: boolean; onEnd: (early?: string) => void; onClose: () => void }) {
  if (!open || !shift || typeof document === "undefined") return null;
  return <Window shift={shift} plan={plan} onEnd={onEnd} onClose={onClose} />;
}

function Window({ shift, plan, onEnd, onClose }: { shift: Shift; plan: ScheduleEntry[]; onEnd: (early?: string) => void; onClose: () => void }) {
  const { t } = useT();
  // Beim Öffnen festgehalten, damit die Frage nicht mitten im Lesen verschwindet.
  const [ms] = useState(() => netMs(shift, serverNow()));
  const planned = useMemo(() => plannedMinutes(shift, plan), [shift, plan]);
  const [why, setWhy] = useState(""), [missing, setMissing] = useState(false);
  const early = planned !== null && ms / 60000 < planned / 2, site = (shift.label || "").trim();
  useEscape(true, onClose);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  return createPortal(
    <div className="sc-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sc ec" role="alertdialog" aria-modal="true" aria-label={t(early ? "endw.early" : "endw.title")}>
        <header>
          {site && <ObjectIcon name={site} size={60} mark />}
          <b>{t(early ? "endw.early" : "endw.title")}</b>
          <span>{site || t("dw.noSite")}</span>
        </header>
        <p className="ec-time">{formatDuration(ms)}</p>
        {planned !== null && <>
          <div className="ec-bar" aria-hidden><i style={{ width: `${Math.max(4, Math.min(100, (ms / 60000 / planned) * 100))}%` }} /></div>
          <p className="sc-sub">{t("endw.of", { dur: formatDuration(planned * 60000) })}</p>
        </>}
        {early && (
          <div className="ec-why" role="group" aria-label={t("endw.missing")}>
            {missing && <p role="alert">{t("endw.missing")}</p>}
            {WHY.map(([id, key]) => (
              <button key={id} type="button" aria-pressed={why === id} onClick={() => { setWhy(id); setMissing(false); }}>
                {why === id && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m4.5 12.8 4.9 4.9L19.5 7" /></svg>}
                {t(key)}
              </button>
            ))}
          </div>
        )}
        <div className="nf-keys">
          <button type="button" onClick={onClose}>{t("common.cancel")}</button>
          <button type="button" className="is-stop" onClick={() => { if (early && !why) { setMissing(true); return; } onEnd(early ? why : undefined); }}>{t("shift.end")}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
