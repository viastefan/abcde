"use client";

import { useT } from "@/lib/i18n/client";
import type { ShiftReport } from "@/lib/shift-check-report";

/**
 * Kleiner Kasten je Schicht (Stefan, 30.12.2026, L3): grün „Alles passt" oder die Auffälligkeiten in
 * kurzen Sätzen. Die Pause steht schon in der Zeile darüber und darum nicht noch einmal hier.
 */
export default function ShiftReportBox({ check }: { check?: ShiftReport }) {
  const { lang } = useT();
  const say = check?.texts?.[lang];
  if (!check || !say) return null;
  const good = check.ok && check.verdict === "passt";
  return (
    <div className="zf-check" data-ok={good || undefined}>
      <b>
        {good && (
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        )}
        {say.title}
      </b>
      {say.findings.map((line, i) => <p key={`f${i}`}>{line}</p>)}
      {say.notes.map((line, i) => <p key={`n${i}`} data-note>{line}</p>)}
    </div>
  );
}
