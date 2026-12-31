"use client";

import { useEffect } from "react";
import { falten, ruhehoehe, ruhig } from "@/lib/falten";

/** Alle Fragen der Website (<details>) gehen weich auf und zu, auch auf dem iPhone. Steht einmal im Fuß; ohne JavaScript klappen sie wie gewohnt. */
export default function Falten() {
  useEffect(() => {
    const klick = (e: MouseEvent) => {
      const ziel = e.target as Element, kopf = ziel.closest?.("main details > summary") as HTMLElement | null;
      if (!kopf || e.defaultPrevented || ruhig() || ziel.closest("a, button")) return;
      e.preventDefault();
      const d = kopf.parentElement as HTMLDetailsElement, von = d.offsetHeight;
      if (d.open && !("zu" in d.dataset)) {
        d.dataset.zu = "";
        ruhehoehe(d); d.open = false; const nach = d.offsetHeight; d.open = true;
        falten(d, von, nach, () => { d.open = false; delete d.dataset.zu; });
      } else {
        delete d.dataset.zu; d.open = true;
        falten(d, von, ruhehoehe(d));
      }
    };
    document.addEventListener("click", klick);
    return () => document.removeEventListener("click", klick);
  }, []);
  return null;
}
