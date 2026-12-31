"use client";

import type { FormEvent, PointerEvent, ReactNode } from "react";

/** Mit der Maus genügt das Darüberfahren, Antippen und Pfeiltasten macht der Radioknopf im Feld selbst.
 *  Schmal (Felder untereinander) öffnet nur das Antippen. Dabei klappt das Feld darüber zu und alles rutscht nach oben:
 *  damit das angetippte Feld nicht wegspringt, hält die Seite es während des Aufklappens an seinem Platz (Stefan, 30.12.2026: „schießt auf einmal auf"). */
export default function Aufklappen({ className, children }: { className: string; children: ReactNode }) {
  const schmal = () => window.innerWidth <= 820;
  const oeffnen = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || schmal()) return;
    const r = (e.target as Element).closest("[data-feld]")?.querySelector("input");
    if (r) r.checked = true;
  };
  const halten = (e: FormEvent) => {
    const feld = (e.target as Element).closest<HTMLElement>("[data-feld]");
    if (!feld || !schmal()) return;
    const soll = Math.max(feld.getBoundingClientRect().top, 70), ende = performance.now() + 900;
    const schritt = () => {
      const d = feld.getBoundingClientRect().top - soll;
      if (Math.abs(d) > 0.5) window.scrollBy(0, d);
      if (performance.now() < ende) requestAnimationFrame(schritt);
    };
    requestAnimationFrame(schritt);
  };
  return <div className={className} onPointerOver={oeffnen} onChange={halten}>{children}</div>;
}
