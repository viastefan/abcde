"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import s from "./seite.module.css";

/** Die App am Rechner als großes Fenster (Stefan, 31.12.2026: „Desktop Ansichten nach unten bringen und anschneiden, rechts ungebunden"): links und oben Luft, rechts und unten läuft es aus der Bühne.
 *  Die Ansicht wechselt von selbst; die Punkte links im Fenster lassen sich wie in der App antippen. */
const SICHT: [string, string, number][] = [["heute", "site.neu.rechner.heute", 22], ["plan", "site.fs.plan", 32.2], ["objekte", "site.fs.objekte", 47.2], ["team", "site.fs.team", 57.6]];

export default function NeuRechner({ titel }: { titel: string }) {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLDivElement>(0.3);
  const [i, setI] = useState(0), [fest, setFest] = useState(false);
  useEffect(() => {
    if (!visible || fest || prefersReducedMotion()) return;
    const w = setTimeout(() => setI((x) => (x + 1) % SICHT.length), 3600);
    return () => clearTimeout(w);
  }, [visible, fest, i]);
  /* eslint-disable @next/next/no-img-element */
  return (
    <div ref={ref} className={s.rechner} role="group" aria-label={titel}>
      {SICHT.map(([k, w], n) => <img key={k} src={`/media/neu/app/${k}.webp?v=4`} alt={n === i ? t(w) : ""} data-an={n === i || undefined} width={1600} height={1000} loading="lazy" decoding="async" draggable={false} />)}
      {SICHT.map(([k, w, y], n) => <button key={k} type="button" aria-label={t(w)} aria-pressed={n === i} style={{ top: `${y}%` }} onClick={() => { setFest(true); setI(n); }} />)}
    </div>
  );
}
