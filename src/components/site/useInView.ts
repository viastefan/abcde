"use client";

import { useEffect, useRef, useState } from "react";

/** Reduce Motion einmal lesen (Client). */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Sichtbarkeit eines Elements (IntersectionObserver).
 *  - `seen`: einmal sichtbar gewesen (für das Einblenden, bleibt true)
 *  - `visible`: gerade sichtbar (Uhren und Automatik laufen nur dann)
 * Ohne IntersectionObserver gilt beides sofort.
 */
export function useInView<T extends HTMLElement>(threshold = 0.25) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      setSeen(true);
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        const on = entries.some((e) => e.isIntersecting);
        setVisible(on);
        if (on) setSeen(true);
      },
      { threshold }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return { ref, seen, visible };
}
