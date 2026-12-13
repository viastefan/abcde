"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Live-Ausschnitt „Zeit nachtragen“ — nachgebaut aus Nachtrag.tsx:
 * Einsätze aus dem Plan ohne erfasste Zeit stehen als Vorschlag da,
 * ein Tipp übernimmt sie. Danach sagt die Karte, was passiert ist:
 * passt zum Plan → im Stundenzettel, weicht ab → bei der Leitung.
 */
type Row = { k: "1" | "2"; ok: boolean };
const ROWS: Row[] = [
  { k: "1", ok: true },
  { k: "2", ok: false },
];

export default function LiveNachtrag() {
  const { t } = useT();
  const [taken, setTaken] = useState<Row[]>([]);
  const open = ROWS.filter((r) => !taken.some((x) => x.k === r.k));
  const last = taken[taken.length - 1];

  return (
    <div className="lv-phone">
      <div className="lv-card rounded-[26px] p-5">
        <div className="flex items-center gap-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/sanduhr.png" alt="" className="h-11 w-11 shrink-0 object-contain" />
          <div className="min-w-0 flex-1">
            <p className="text-[19px] font-extrabold tracking-[-0.03em]">{t("site.live.nt.title")}</p>
            <p className="text-[14px] font-semibold text-soft">{t("site.live.nt.sub")}</p>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-paper" aria-hidden>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </span>
        </div>

        {last && (
          <div key={last.k} className={`lv-swap mt-4 flex items-start gap-2.5 rounded-2xl px-4 py-3 ${last.ok ? "tg tg-blue" : "bg-fill"}`} aria-live="polite">
            {last.ok ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="mt-0.5 shrink-0 text-soft" aria-hidden><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
            )}
            <p className="text-[15px] font-semibold leading-snug">{t(last.ok ? "site.live.nt.ok" : "site.live.nt.check")}</p>
          </div>
        )}

        {open.length > 0 ? (
          <ul className="mt-4 flex flex-col gap-2">
            {open.map((r) => (
              <li key={r.k} className="lv-swap">
                <button
                  type="button"
                  onClick={() => setTaken((x) => [...x, r])}
                  className="lv-nt-row flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold tabular-nums tracking-tight">{t(`site.live.nt.${r.k}.when`)}</span>
                    <span className="block truncate text-[14px] font-semibold text-soft">{t(`site.live.nt.${r.k}.from`)}</span>
                  </span>
                  <span className="lv-take shrink-0 text-[15px] font-bold">{t("site.live.nt.take")}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <button type="button" onClick={() => setTaken([])} className="mt-4 text-[15px] font-bold text-soft transition hover:text-ink">
            {t("site.live.again")}
          </button>
        )}
      </div>
      <p className="lv-hint">{t("site.live.tap")}</p>
    </div>
  );
}
