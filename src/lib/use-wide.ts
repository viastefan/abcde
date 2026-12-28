"use client";

import { useEffect, useState } from "react";

/** Breiter Rechner? Ohne Fenster (Server, erstes Bild) gilt die schmale Fassung. */
export function useWide(min = 1260): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const q = window.matchMedia(`(min-width: ${min}px)`);
    const on = () => setWide(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, [min]);
  return wide;
}
