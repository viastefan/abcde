"use client";

import type { PointerEvent, ReactNode } from "react";

/** Mit der Maus genügt das Darüberfahren, Antippen und Pfeiltasten macht der Radioknopf im Feld selbst. */
export default function Aufklappen({ className, children }: { className: string; children: ReactNode }) {
  const oeffnen = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = (e.target as Element).closest("[data-feld]")?.querySelector("input");
    if (r) r.checked = true;
  };
  return <div className={className} onPointerOver={oeffnen}>{children}</div>;
}
