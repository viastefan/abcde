"use client";

import { useEffect, useState } from "react";
import { NoteComposer } from "./Notes";

/**
 * Besonderes melden (Stefan, 17.12.2026): Während der Schicht etwas Auffälliges festhalten, Dreck, Kot,
 * Schaden, Gefahr, Fund, mit Foto oder Video. Hängt an der laufenden Schicht, die Leitung wird informiert.
 * Wird auch von der Android-App als eingebettete Seite geöffnet (`section=special`).
 */
export default function SpecialView() {
  const [shift, setShift] = useState<{ id: string; label?: string } | null | undefined>(undefined);
  useEffect(() => {
    fetch("/api/shifts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const run = (d?.shifts || []).find((s: { status: string }) => s.status === "running" || s.status === "paused");
        setShift(run ? { id: run.id, label: run.label } : null);
      })
      .catch(() => setShift(null));
  }, []);
  if (shift === undefined) return null;
  return (
    <div className="mx-auto max-w-xl">
      <p className="mb-4 text-[16px] font-medium text-soft">
        {shift ? `Das hängt an deine Schicht${shift.label ? ` bei ${shift.label}` : ""}. Die Leitung bekommt sofort Bescheid.` : "Du hast gerade keine Schicht gestartet. Die Meldung geht trotzdem an die Leitung."}
      </p>
      <NoteComposer
        startKind="besonderheit"
        preset={shift ? { type: "schicht", id: shift.id, siteName: shift.label, label: shift.label ? `Schicht: ${shift.label}` : "Laufende Schicht" } : undefined}
      />
    </div>
  );
}
