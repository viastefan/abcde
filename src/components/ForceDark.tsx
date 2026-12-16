"use client";
import { useEffect } from "react";
/** Setzt für diese Seite den Dunkelmodus (nur Test-Startseite 2), räumt beim Verlassen auf. */
export default function ForceDark() {
  useEffect(() => {
    const r = document.documentElement;
    const had = r.classList.contains("dark");
    r.classList.add("dark");
    return () => { if (!had) r.classList.remove("dark"); };
  }, []);
  return null;
}
