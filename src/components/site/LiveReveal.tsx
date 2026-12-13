"use client";

import type { ReactNode } from "react";
import { useInView } from "./useInView";

/**
 * Hülle einer Live-Zeile: setzt `data-in`, sobald sie ins Bild kommt.
 * Die Bewegung selbst (Foto, App-Ausschnitt, Text) steht in
 * src/app/styles/site-motion.css (.lv-row[data-in]) — transform und
 * opacity auf der Apple-Kurve, bei Reduce Motion ohne Bewegung.
 */
export default function LiveReveal({ children, className = "", side = "left" }: { children: ReactNode; className?: string; side?: "left" | "right" }) {
  const { ref, seen } = useInView<HTMLDivElement>(0.18);
  return (
    <div ref={ref} className={`lv-row ${className}`} data-side={side} data-in={seen ? "" : undefined}>
      {children}
    </div>
  );
}
