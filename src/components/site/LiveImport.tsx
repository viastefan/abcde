"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { prefersReducedMotion, useInView } from "./useInView";

/**
 * Live-Ausschnitt „Daten übernehmen“ für die Wechsel-Seite — nach dem
 * Import-Assistenten der App (ImportWizard.tsx): Art wählen, Datei,
 * Prüfung Zeile für Zeile, Duplikate werden nicht still überschrieben.
 * Beispieldaten, kein Upload. Startet einmal von selbst, wenn sichtbar.
 */
type Kind = "employees" | "sites" | "schedule";
const KINDS: { k: Kind; icon: string; file: string }[] = [
  { k: "employees", icon: "team", file: "mitarbeiter.csv" },
  { k: "sites", icon: "objekte", file: "objekte.xlsx" },
  { k: "schedule", icon: "kalender", file: "plan.ics" },
];
const ROWS: Record<Kind, { a: string; b: string; dup?: boolean }[]> = {
  employees: [
    { a: "Ana Kovač", b: "ana@beispiel.de" },
    { a: "Jonas Weber", b: "jonas@beispiel.de" },
    { a: "Marta Nowak", b: "marta@beispiel.de" },
    { a: "Ilir Berisha", b: "ilir@beispiel.de" },
    { a: "Ana Kovač", b: "ana@beispiel.de", dup: true },
  ],
  sites: [
    { a: "Praxis am Stadtpark", b: "Parkstraße 4" },
    { a: "Büro Hafenstraße", b: "Hafenstraße 12" },
    { a: "Kita Sonnenhof", b: "Am Hang 3" },
    { a: "Hotel am Markt", b: "Marktplatz 1" },
  ],
  schedule: [
    { a: "Mo 06:00–09:30", b: "Praxis am Stadtpark" },
    { a: "Mo 17:30–20:00", b: "Kita Sonnenhof" },
    { a: "Di 07:00–11:00", b: "Büro Hafenstraße" },
    { a: "Mi 18:00–21:00", b: "Hotel am Markt" },
  ],
};

export default function LiveImport() {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLDivElement>(0.45);
  const [kind, setKind] = useState<Kind>("employees");
  const [step, setStep] = useState(-1); // -1 bereit, 0..n Zeilen geprüft
  const auto = useRef(false);
  const rows = ROWS[kind];
  const running = step >= 0 && step < rows.length;
  const done = step >= rows.length;

  useEffect(() => {
    if (!visible || auto.current) return;
    auto.current = true;
    const id = window.setTimeout(() => setStep(0), 700);
    return () => window.clearTimeout(id);
  }, [visible]);

  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => setStep((s) => s + 1), prefersReducedMotion() ? 0 : 420);
    return () => window.clearTimeout(id);
  }, [running, step]);

  const ok = rows.slice(0, Math.max(0, step)).filter((r) => !r.dup).length;
  const dup = rows.slice(0, Math.max(0, step)).filter((r) => r.dup).length;
  const file = KINDS.find((x) => x.k === kind)!;

  return (
    <div ref={ref} className="lv-card li rounded-[30px] p-5 sm:p-6">
      <div className="li-kinds" role="tablist" aria-label={t("site.wechsel.import.label")}>
        {KINDS.map((x) => (
          <button
            key={x.k}
            type="button"
            role="tab"
            aria-selected={kind === x.k}
            onClick={() => {
              setKind(x.k);
              setStep(-1);
            }}
            className={`li-kind ${kind === x.k ? "is-on" : ""}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/icons3d/${x.icon}.png`} alt="" aria-hidden />
            <span>{t(`site.wechsel.import.${x.k}`)}</span>
          </button>
        ))}
      </div>

      <div className="li-file mt-4">
        <span className="li-doc" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></svg>
        </span>
        <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{file.file}</span>
        <span className="text-[14px] font-semibold tabular-nums text-soft">{t("site.wechsel.import.rows", { n: rows.length })}</span>
      </div>

      <ul key={kind} className="mt-3 flex flex-col gap-1.5" aria-live="polite">
        {rows.map((r, i) => {
          const state = i < step ? (r.dup ? "dup" : "ok") : i === step && running ? "now" : "wait";
          return (
            <li key={i} className={`li-row is-${state}`} style={{ ["--i" as string]: i }}>
              <span className="li-mark" aria-hidden>
                {state === "ok" && (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                )}
                {state === "dup" && <b>!</b>}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold">{r.a}</span>
                <span className="block truncate text-[14px] font-semibold text-soft">
                  {state === "dup" ? t("site.wechsel.import.dup") : r.b}
                </span>
              </span>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {done ? (
          <p className="lv-swap tg tg-blue flex-1 rounded-2xl px-4 py-3 text-[15px] font-semibold">
            {dup > 0 ? t("site.wechsel.import.doneDup", { n: ok, d: dup }) : t("site.wechsel.import.done", { n: ok })}
          </p>
        ) : (
          <button
            type="button"
            disabled={running}
            onClick={() => setStep(0)}
            className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-[15px] font-bold text-paper transition active:scale-95 disabled:opacity-50"
          >
            {running ? t("site.wechsel.import.checking") : t("site.wechsel.import.start")}
          </button>
        )}
        {done && (
          <button type="button" onClick={() => setStep(0)} className="text-[15px] font-bold text-soft transition hover:text-ink">
            {t("site.live.again")}
          </button>
        )}
      </div>
      <p className="mt-4 text-[14px] font-semibold text-soft">{t("site.wechsel.import.note")}</p>
    </div>
  );
}
