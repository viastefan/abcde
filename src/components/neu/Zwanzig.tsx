"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useInView } from "@/components/site/useInView";
import Ziffern from "./Ziffern";
import g from "./seite.module.css";
import s from "./wechsel.module.css";

/** „20 Minuten, deine Daten, live." als große Uhr, die wirklich herunterzählt, sobald man sie sieht (Stefan, 31.12.2026). */
export default function Zwanzig({ children }: { children: ReactNode }) {
  const { ref, visible } = useInView<HTMLDivElement>(0.4), [sek, setSek] = useState(1200);
  useEffect(() => { if (!visible) return; const w = setInterval(() => setSek((v) => (v ? v - 1 : 1200)), 1000); return () => clearInterval(w); }, [visible]);
  return (
    <div ref={ref} className={`${g.buehne} ${s.zwanzig}`}>
      {children}
      <div aria-hidden><Ziffern wert={`${String(Math.floor(sek / 60)).padStart(2, "0")}:${String(sek % 60).padStart(2, "0")}`} /></div>
    </div>
  );
}
