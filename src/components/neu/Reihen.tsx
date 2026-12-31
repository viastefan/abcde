"use client";

import { useState } from "react";
import s from "./sicher.module.css";

/** Große Namen untereinander, je Zeile ihre Aufgabe; ein Tipp klappt die Erklärung auf (Stefan, 31.12.2026). Der Text steht immer im Dokument. */
export default function Reihen({ zeilen }: { zeilen: [name: string, aufgabe: string, text: string][] }) {
  const [an, setAn] = useState<number | null>(0);
  return (
    <div className={s.reihen}>
      {zeilen.map(([a, b, c], i) => (
        <div key={a} data-an={an === i || undefined}>
          <button type="button" aria-expanded={an === i} onClick={() => setAn(an === i ? null : i)}><b>{a}</b><span>{b}</span><i aria-hidden /></button>
          <div><p>{c}</p></div>
        </div>
      ))}
    </div>
  );
}
