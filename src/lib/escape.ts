"use client";

import { useEffect, useRef } from "react";

/**
 * Escape schließt immer nur das oberste Fenster (31.12.2026). Vorher hörte jedes offene Fenster für sich zu:
 * lag eins auf dem anderen, schloss ein Druck beide, und der Weg eine Ebene zurück war weg.
 */
const open: { run: () => void }[] = [];
let listening = false;
function onKey(e: KeyboardEvent) {
  if (e.key !== "Escape" || e.defaultPrevented) return;
  open[open.length - 1]?.run();
}

export function useEscape(active: boolean, run: () => void) {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    if (!active) return;
    const me = { run: () => latest.current() };
    open.push(me);
    if (!listening) { document.addEventListener("keydown", onKey); listening = true; }
    return () => {
      const i = open.indexOf(me);
      if (i >= 0) open.splice(i, 1);
    };
  }, [active]);
}
