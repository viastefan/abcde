"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { breakMsTotal, type Shift } from "@/lib/types";
import { TimeInput } from "./TimeField";

/**
 * Zurückgeschickte Zeit korrigieren (Prüfung 31.12.2026, 15.6), wie `TimeFixSheet` am iPhone: Anfang, Ende, Pause und ein Satz.
 * Danach liegt die Schicht wieder bei der Leitung (`PATCH /api/shifts`, `fixTime`).
 */
const hm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
/** Uhrzeit am Tag des Beginns; liegt das Ende davor, war es am nächsten Tag. */
const at = (day: Date, time: string, after?: Date) => {
  const [h, m] = time.split(":").map(Number);
  const d = new Date(day);
  d.setHours(h || 0, m || 0, 0, 0);
  if (after && d <= after) d.setDate(d.getDate() + 1);
  return d;
};

export default function TimeFix({ shift, onDone }: { shift: Shift; onDone: () => void | Promise<void> }) {
  const { t } = useT();
  const oldBreak = Math.round(breakMsTotal(shift) / 60000);
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(hm(shift.startAt));
  const [to, setTo] = useState(hm(shift.endAt || shift.startAt));
  const [pause, setPause] = useState(String(oldBreak));
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (shift.approval?.status !== "zurueck") return null;

  const changed = from !== hm(shift.startAt) || to !== hm(shift.endAt || shift.startAt) || (Number(pause) || 0) !== oldBreak;
  const field = "min-w-0 flex-1 rounded-2xl bg-paper px-3 py-3 text-[16px] font-semibold tabular-nums outline-none";
  async function send() {
    if (busy || why.trim().length < 3 || !from || !to) return;
    setBusy(true);
    setError("");
    const start = at(new Date(shift.startAt), from);
    const res = await fetch("/api/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: shift.id, action: "fixTime", startAt: start.toISOString(), endAt: at(start, to, start).toISOString(), breakMinutes: Number(pause) || 0, reason: why.trim() }),
    }).catch(() => null);
    if (res?.ok) { setOpen(false); await onDone(); }
    else setError((await res?.json().catch(() => null))?.error || t("tfx.failed"));
    setBusy(false);
  }

  return (
    <div className="mt-3 rounded-[20px] bg-fill p-4">
      {shift.approval.comment && <p className="text-[15px] font-semibold leading-snug">„{shift.approval.comment}“</p>}
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-3 h-11 w-full rounded-full bg-paper text-[15px] font-semibold">{t("tfx.open")}</button>
      ) : (
        <div className="mt-3 flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <TimeInput aria-label={t("tfx.from")} value={from} onChange={(e) => setFrom(e.target.value)} className={field} />
            <span className="text-[15px] font-medium text-soft">{t("tfx.to")}</span>
            <TimeInput aria-label={t("tfx.end")} value={to} onChange={(e) => setTo(e.target.value)} className={field} />
          </div>
          <label className="flex items-center justify-between gap-3 px-1 text-[15px] font-semibold">
            {t("tfx.pause")}
            <input type="number" inputMode="numeric" min={0} max={600} value={pause} onChange={(e) => setPause(e.target.value)} className="w-24 rounded-2xl bg-paper px-3 py-3 text-right text-[16px] font-semibold tabular-nums outline-none" />
          </label>
          <textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t("tfx.why")} aria-label={t("tfx.why")} className="w-full resize-none rounded-2xl bg-paper px-4 py-3 text-[16px] font-medium outline-none [field-sizing:content] placeholder:text-soft" />
          {error && <p className="text-[15px] font-semibold text-danger">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => { setOpen(false); setError(""); }} className="h-11 flex-1 rounded-full bg-paper text-[15px] font-semibold">{t("tfx.cancel")}</button>
            <button type="button" disabled={busy || why.trim().length < 3 || !from || !to} onClick={() => void send()} className="h-11 flex-1 rounded-full bg-ink text-[15px] font-semibold text-paper disabled:opacity-50">{t(changed ? "tfx.send" : "tfx.same")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
