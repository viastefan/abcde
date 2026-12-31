"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { falten, ruhehoehe } from "@/lib/falten";

const SCHMAL = "(max-width: 1100px)";

/**
 * Breit liegt immer genau ein Feld offen: Darüberfahren, Antippen oder Leertaste öffnet es, das vorige geht zu.
 * Schmal (Felder untereinander) ist jedes Feld für sich: Antippen klappt es weich auf oder zu, die anderen bleiben, wie sie sind, und die Seite springt nicht (Stefan, 31.12.2026).
 */
export default function Aufklappen({ className, children }: { className: string; children: ReactNode }) {
  const reihe = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const r = reihe.current, mq = window.matchMedia(SCHMAL);
    if (!r) return;
    const knoepfe = [...r.querySelectorAll<HTMLInputElement>("[data-feld] > input")];
    const melden = () => r.dispatchEvent(new Event("streifen")); // Spot.tsx läuft nur im offenen Feld
    const nur = (an?: HTMLInputElement) => { for (const k of knoepfe) k.checked = k === an; melden(); };
    const art = () => { if (!mq.matches) nur(knoepfe.find((k) => k.checked) ?? knoepfe[0]); };
    const drueber = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || mq.matches) return;
      const k = (e.target as Element).closest("[data-feld]")?.querySelector("input");
      if (k && !k.checked) nur(k);
    };
    const wechsel = (e: Event) => {
      const k = e.target as HTMLInputElement, feld = k.closest<HTMLElement>("[data-feld]");
      if (!feld) return;
      if (!mq.matches) { nur(k); return; }
      const an = k.checked;
      let von = feld.offsetHeight; // läuft noch eine Bewegung, geht es von dort weiter
      const nach = ruhehoehe(feld);
      if (von === nach) { k.checked = !an; von = feld.offsetHeight; k.checked = an; }
      falten(feld, von, nach); melden();
    };
    art();
    mq.addEventListener("change", art); r.addEventListener("pointerover", drueber); r.addEventListener("change", wechsel);
    return () => { mq.removeEventListener("change", art); r.removeEventListener("pointerover", drueber); r.removeEventListener("change", wechsel); };
  }, []);
  return <div ref={reihe} className={className}>{children}</div>;
}
