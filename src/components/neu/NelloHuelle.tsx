"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/** Nello erscheint als Ganzes: Erst wenn Körper, Augen und Arme alle geladen sind, wird er sichtbar. Sonst standen bei langsamem Netz kurz Augen ohne Körper da. */
export default function NelloHuelle({ children, ...rest }: { className: string; style?: CSSProperties; "data-winkt"?: boolean; children: ReactNode }) {
  const h = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = h.current!, bilder = [...el.querySelectorAll("img")];
    for (const b of bilder) b.loading = "eager";
    let weg = false;
    Promise.all(bilder.map((b) => b.decode().catch(() => {}))).then(() => { if (!weg) el.dataset.ganz = "1"; });
    return () => { weg = true; };
  }, []);
  return <span ref={h} {...rest} aria-hidden>{children}</span>;
}
