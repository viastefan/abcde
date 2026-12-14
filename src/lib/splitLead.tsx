import type { ReactNode } from "react";

/**
 * Überschrift „fett + grau im selben Satz" (Stefan, 13./14.12.2026):
 * der erste Satz kräftig, alles danach in derselben Schrift, nur ruhiger
 * und grau. Ein einzelner Satz bleibt unverändert.
 */
export function splitLead(text: string): ReactNode {
  const m = /^(.+?[.!?:])\s+(.+)$/.exec(text.trim());
  if (!m) return text;
  return (
    <>
      {m[1]} <span className="lead-soft">{m[2]}</span>
    </>
  );
}
