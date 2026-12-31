"use client";

import { useEffect, useState } from "react";
import s from "./gesicht.module.css";

/** Wer hinter Stundello steht. Bilder: je ein quadratischer Ausschnitt (440 px), der Kopf genau in der Mitte und bei beiden gleich groß, gut die halbe Höhe. Nie groß zeigen (Stefan, 31.12.2026: „niemals so groß und jeden einzeln"). */
export const TEAM = {
  stefan: { vor: "Stefan", nach: "Dirnberger", bild: "/images/gesicht-stefan.webp" },
  ramon: { vor: "Ramon", nach: "Dehner", bild: "/images/gesicht-ramon.webp" },
} as const;
export type Wer = keyof typeof TEAM;
export const LEUTE = Object.keys(TEAM) as Wer[];

/** Werktags zwischen 8 und 18 Uhr deutscher Zeit leuchtet der Punkt, sonst fehlt er: nachts behauptet niemand, da zu sein. */
export function useDa() {
  const [da, setDa] = useState(false);
  useEffect(() => {
    const teile = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((p) => [p.type, p.value]));
    setDa(!["Sat", "Sun"].includes(teile.weekday) && +teile.hour >= 8 && +teile.hour < 18);
  }, []);
  return da;
}

/** Kleines rundes Profilbild, das lebt: das Bild atmet ganz ruhig. Ohne `wer` wechseln sich beide ab. */
export default function Gesicht({ wer, size = 44, punkt }: { wer?: Wer; size?: number; punkt?: boolean }) {
  return (
    <span className={s.gesicht} style={{ width: size, height: size }} data-beide={wer ? undefined : true} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span>{(wer ? [wer] : LEUTE).map((w) => <img key={w} src={TEAM[w].bild} alt="" width={size} height={size} draggable={false} />)}</span>
      {punkt && <i />}
    </span>
  );
}
