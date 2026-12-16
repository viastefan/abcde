"use client";

import { useEffect, useState } from "react";
import { saisonEmoji } from "@/lib/saison";

/** Erst die Hand 👋, dann wechselt sie weich zum Saison-Symbol (Nikolaus, Osterhase …). */
export default function GruessEmoji() {
  const [saison, setSaison] = useState<string | null>(null);
  const [wechsel, setWechsel] = useState(false);

  useEffect(() => {
    const e = saisonEmoji();
    if (!e) return;
    setSaison(e);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = window.setTimeout(() => setWechsel(true), reduced ? 0 : 1600);
    return () => window.clearTimeout(id);
  }, []);

  const st = (an: boolean): React.CSSProperties => ({
    display: "inline-block",
    transition: "opacity .45s ease, transform .6s cubic-bezier(.3,1.5,.5,1)",
    opacity: an ? 1 : 0,
    transform: an ? "none" : "scale(.4) rotate(-24deg)",
  });

  return (
    <span aria-hidden className="relative mr-2 inline-block align-[-0.06em] text-[0.92em]">
      <span style={{ ...st(!wechsel), position: saison ? "relative" : undefined }}>👋</span>
      {saison && <span style={{ ...st(wechsel), position: "absolute", left: 0, top: 0 }}>{saison}</span>}
    </span>
  );
}
