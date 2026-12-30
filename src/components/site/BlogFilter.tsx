"use client";

import Link from "next/link";
import { useState } from "react";
import BlogBild from "@/components/site/BlogBild";

export type BlogKarte = { slug: string; title: string; text: string; img: string; tag: string; date: string; iso: string; min: number };

/**
 * Wissen-Übersicht (Stefan, 23.12.2026): Themen als Filter, der neueste Beitrag groß, alle weiteren als Karten mit Bild.
 * Ohne Trennlinien, jede Karte ein eigener Kasten.
 */
export default function BlogFilter({ liste }: { liste: BlogKarte[] }) {
  const [thema, setThema] = useState<string | null>(null);
  const themen = [...new Set(liste.map((a) => a.tag))].map((t) => ({ t, n: liste.filter((a) => a.tag === t).length }));
  const sicht = thema ? liste.filter((a) => a.tag === thema) : liste;
  const erst = thema ? null : sicht[0];
  const rest = erst ? sicht.slice(1) : sicht;
  const meta = (a: BlogKarte) => (
    <p className="bgl-meta"><span className="bga-tag">{a.tag}</span><span>{a.min} Min.</span><time dateTime={a.iso}>{a.date}</time></p>
  );
  return (
    <div className="bgl">
      <div className="bgl-themen" role="group" aria-label="Themen">
        <button type="button" className={thema === null ? "is-on" : ""} aria-pressed={thema === null} onClick={() => setThema(null)}>Alle <span>{liste.length}</span></button>
        {themen.map(({ t, n }) => (
          <button key={t} type="button" className={thema === t ? "is-on" : ""} aria-pressed={thema === t} onClick={() => setThema(t)}>{t} <span>{n}</span></button>
        ))}
      </div>
      {erst && (
        <Link prefetch={false} href={`/blog/${erst.slug}`} className="bgl-erst">
          <BlogBild src={erst.img} gross />
          <span className="bgl-erst-tx">
            {meta(erst)}
            <b>{erst.title}</b>
            <span className="bgl-text">{erst.text}</span>
            <em>Beitrag lesen</em>
          </span>
        </Link>
      )}
      <ul className="bgk">
        {rest.map((a) => (
          <li key={a.slug}>
            <Link prefetch={false} href={`/blog/${a.slug}`}>
              <BlogBild src={a.img} />
              <span className="bgk-tx">
                {meta(a)}
                <b>{a.title}</b>
                <span className="bgl-text">{a.text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
