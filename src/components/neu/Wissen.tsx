"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { prefersReducedMotion } from "@/components/site/useInView";
import { Bild } from "./Lesen";
import s from "./magazin.module.css";

export type Karte = { slug: string; title: string; text: string; img: string; tag: string; date: string; min: number };

/** Beiträge, in denen es um eine Zahl geht, zeigen genau diese Zahl. Alle anderen zeigen ihr Bild: die App als Telefon oder das Foto. */
const ZAHL: Record<string, string> = {
  "minijob-grenze-2027": "633 €", "arbeitszeitnachweis-gebaeudereinigung": "7 Tage", "mindestlohn-gebaeudereinigung-2027": "14,60 €",
  "pausen-und-ruhezeiten": "30 Min.", "reinigungsfirma-gruenden": "10", "vier-farben-system": "4",
};
const FARBEN = ["#e2463c", "#f4bd2f", "#1f7af0", "#2fa866"];
/** Das Titelblatt steht auf dem unteren Rand der Karte. */
function Titelblatt({ a }: { a: Pick<Karte, "slug" | "img"> }) {
  const z = ZAHL[a.slug];
  if (!z) return <span className={s.blatt} data-foto={a.img.startsWith("/photos/") || undefined} aria-hidden><Bild src={a.img} name={a.slug} /></span>;
  return (
    <span className={s.blatt} style={{ "--l": Math.max(4.4, z.length) } as CSSProperties} aria-hidden>
      {a.slug === "vier-farben-system" && <i>{FARBEN.map((f) => <u key={f} style={{ background: f }} />)}</i>}
      <b data-tief={/[g,]/.test(z) || undefined}>{z}</b>
    </span>
  );
}
const Angaben = ({ a }: { a: Karte }) => <small>{a.tag}, {a.date}, {a.min} Min.</small>;

/** Der neueste Beitrag, groß unter der Überschrift. */
export function Erster({ a }: { a: Karte }) {
  return <Link prefetch={false} href={`/blog/${a.slug}`} className={s.erster}><div><h2>{a.title}</h2><p>{a.text}</p><Angaben a={a} /></div><Titelblatt a={a} /></Link>;
}

/** Breiten der Karten (von 6 Spalten), sodass jede Reihe voll wird, egal wie viele Beiträge übrig sind. */
const REIHEN = [[4, 2], [2, 2, 2], [3, 3], [2, 4], [2, 2, 2]];
export function breiten(n: number): number[] {
  const b: number[] = [];
  for (let i = 0; n > 0; i++) {
    const r = n === 1 ? [6] : n === 2 || n === 4 ? [3, 3] : REIHEN[i % REIHEN.length];
    b.push(...r.slice(0, n)); n -= r.length;
  }
  return b;
}

/** Alle Beiträge mit Themen als Filter (mit Anzahl); beim Wechsel gleiten die Karten an ihren neuen Platz. */
export default function Wissen({ liste }: { liste: Karte[] }) {
  const [thema, setThema] = useState("");
  const themen = [...new Set(liste.map((a) => a.tag))], sicht = thema ? liste.filter((a) => a.tag === thema) : liste, b = breiten(sicht.length);
  const waehlen = (x: string) => {
    const los = () => flushSync(() => setThema(x)), d = document as Document & { startViewTransition?: (f: () => void) => unknown };
    if (d.startViewTransition && !prefersReducedMotion()) d.startViewTransition(los); else setThema(x);
  };
  return (
    <>
      <div className={s.themen} role="group" aria-label="Themen">{["", ...themen].map((x) => <button key={x} type="button" aria-pressed={thema === x} onClick={() => waehlen(x)}>{x || "Alle"}<span>{x ? liste.filter((a) => a.tag === x).length : liste.length}</span></button>)}</div>
      <ul className={s.heft} data-heft>
        {sicht.map((a, i) => (
          <li key={a.slug} data-b={b[i]} data-quer={(b[i] > 3 && !ZAHL[a.slug]) || undefined} style={{ viewTransitionName: `b-${a.slug}` } as CSSProperties}>
            <Link prefetch={false} href={`/blog/${a.slug}`}><div><h3>{a.title}</h3><p>{a.text}</p><Angaben a={a} /></div><Titelblatt a={a} /></Link>
          </li>
        ))}
      </ul>
    </>
  );
}
