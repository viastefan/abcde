"use client";

import Link from "next/link";
import { useState } from "react";
import { Beitraege, Bild, lesen as s } from "./Lesen";

export type Karte = { slug: string; title: string; text: string; img: string; tag: string; date: string; min: number };

/** Der neueste Beitrag, groß unter der Überschrift. */
export function Erster({ a }: { a: Karte }) {
  return <Link prefetch={false} href={`/blog/${a.slug}`} className={s.erster}><Bild src={a.img} name={a.slug} /><div><h2>{a.title}</h2><p>{a.text}</p><small>{a.tag}, {a.date}, {a.min} Min.</small></div></Link>;
}

/** Alle Beiträge mit Themen als Filter. Alle Links stehen im Dokument, sichtbar sind erst neun. */
export default function Wissen({ liste }: { liste: Karte[] }) {
  const [thema, setThema] = useState(""), [alle, setAlle] = useState(false);
  const themen = [...new Set(liste.map((a) => a.tag))], sicht = thema ? liste.filter((a) => a.tag === thema) : liste;
  return (
    <>
      <div className={s.themen} role="group" aria-label="Themen">{["", ...themen].map((x) => <button key={x} type="button" aria-pressed={thema === x} onClick={() => setThema(x)}>{x || "Alle"}</button>)}</div>
      <Beitraege zu={!alle} liste={sicht.map((a) => ({ href: `/blog/${a.slug}`, h: a.title, p: a.text, bild: a.img, unter: `${a.tag}, ${a.date}, ${a.min} Min.` }))} />
      {!alle && sicht.length > 9 && <p className={s.noch}><button type="button" onClick={() => setAlle(true)}>Alle {sicht.length} Beiträge zeigen</button></p>}
    </>
  );
}
