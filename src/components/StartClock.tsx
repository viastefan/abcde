"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";
import { serverNow } from "@/lib/servertime";
import ObjectIcon from "./ObjectIcon";

/** Jede volle Sekunde ein Takt, nach der Uhr des Servers: dieselbe, die auch den Start aufschreibt. */
export function useSecond(on = true): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    if (!on) return;
    let id = 0;
    const tick = () => { const n = serverNow(); setNow(new Date(n)); id = window.setTimeout(tick, 1000 - (n % 1000) + 8); };
    tick();
    return () => window.clearTimeout(id);
  }, [on]);
  return now;
}

const two = (n: number) => String(n).padStart(2, "0");

/** Die Uhrzeit in der Taste „Schicht starten" (Stefan, 31.12.2026, 18:20): der Doppelpunkt atmet im Sekundentakt. */
export function KeyClock() {
  const now = useSecond();
  if (!now) return null;
  return <time className="sc-key" aria-hidden>{two(now.getHours())}<i data-off={now.getSeconds() % 2 ? "" : undefined}>:</i>{two(now.getMinutes())}</time>;
}

/**
 * Vor dem Start (Stefan, 31.12.2026, 18:20: „im Pop-up auch nochmal sichtbar zeigen, wie viel Uhr es jetzt genau ist, live … Desktop auch").
 * Oben das Objekt, groß die laufende Uhr mit Sekunden, darunter eine Taste. iPhone: Views/StartSheet.swift, Android: StartSheet.kt.
 */
export default function StartClock({ open, site, range, busy, onStart, onClose }: { open: boolean; site: string; range?: string; busy: boolean; onStart: () => void; onClose: () => void }) {
  const { t } = useT(), now = useSecond(open), go = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null, key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    // Enter startet: die Taste ist gleich gewählt.
    const f = window.setTimeout(() => go.current?.focus({ preventScroll: true }), 60);
    return () => { document.removeEventListener("keydown", key); window.clearTimeout(f); before?.focus?.({ preventScroll: true }); };
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  const s = now?.getSeconds() ?? 0, hm = now ? `${two(now.getHours())}:${two(now.getMinutes())}` : "--:--";
  return createPortal(
    <div className="sc-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="sc" role="dialog" aria-modal="true" aria-label={t("plus.shift")}>
        <header>
          {site && <ObjectIcon name={site} size={48} mark />}
          <span className="sc-who"><b>{site || t("plus.shift")}</b>{range ? t("start.plan", { range }) : t("start.free")}</span>
          <button type="button" aria-label={t("common.cancel")} onClick={onClose} disabled={busy}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M5 5l14 14M19 5 5 19" /></svg></button>
        </header>
        <p className="sc-time" role="timer" aria-label={hm}><b>{hm}</b><span>{two(s)}</span></p>
        <div className="sc-rule" aria-hidden>{Array.from({ length: 60 }, (_, i) => <i key={i} className={i === s ? "is-now" : i < s ? "is-on" : i % 15 === 0 ? "is-q" : ""} />)}</div>
        <p className="sc-sub">{t("start.run")}</p>
        <button ref={go} type="button" className="sc-go" onClick={onStart} disabled={busy}>{busy ? <span className="shift-start-spin" aria-hidden /> : t("start.now")}</button>
      </div>
    </div>,
    document.body,
  );
}
