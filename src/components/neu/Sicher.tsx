import type { CSSProperties } from "react";
import Link from "next/link";
import { SFlach } from "@/components/Logo";
import g from "./seite.module.css";
import s from "./sicher.module.css";

/** Die Garantie als Urkunde: ein weißes Blatt, vier Klauseln zum Aufklappen (Stefan, 31.12.2026: „weniger Inhalt"), oben rechts das Siegel, das sich zuzieht. */
export function Urkunde({ h, klauseln }: { h: string; klauseln: { nr: string; title: string; text: string }[] }) {
  return (
    <article className={s.urkunde}>
      <h3>{h}</h3>
      <div>{klauseln.map((x) => <details key={x.nr}><summary><h4><span>{x.nr}</span> {x.title}</h4><i aria-hidden /></summary><p>{x.text}</p></details>)}</div>
      <i className={s.siegel} aria-hidden><svg viewBox="0 0 120 120" fill="none"><circle cx="60" cy="60" r="60" /><circle data-lauf pathLength={1} cx="60" cy="60" r="30" transform="rotate(-90 60 60)" /></svg><SFlach /></i>
    </article>
  );
}

/** „Wo deine Daten liegen", klein auf der Sicherheitsseite: Ort groß, Kreise, die von ihm ausgehen, drei Tatsachen, ein Weg zur ganzen Liste. */
export type DatenText = { ort: string; hier: string; fakten: [h: string, p: string][]; alle: string };
export function DatenKlein({ x }: { x: DatenText }) {
  return (
    <div className={s.klein} id="daten">
      <div className={s.ort}><h2>{x.ort}</h2><p>{x.hier}</p><i aria-hidden>{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/media/neu/frankfurt.webp?v=1" alt="" width={1000} height={760} loading="lazy" draggable={false} /><u /><u /><u /></i><small>© OpenStreetMap</small></div>
      <div className={s.fakten}>
        {x.fakten.map(([h, p]) => <p key={h}><b>{h}</b>{p}</p>)}
        <Link prefetch={false} href="/daten" className={g.zweite}>{x.alle}</Link>
      </div>
    </div>
  );
}

/** Alle Unterlagen als Blätter im Fächer, unten von der Bühne angeschnitten. */
export function Blaetter({ blaetter }: { blaetter: [string, string][] }) {
  return (
    <div className={`${g.buehne} ${s.blaetterB}`}>
      <ul className={s.blaetter}>
        {blaetter.map(([h, p], i) => <li key={h} style={{ "--i": i } as CSSProperties}><span aria-hidden>PDF</span><h3>{h}</h3><p>{p}</p><i aria-hidden /><i aria-hidden /><i aria-hidden /><i aria-hidden /></li>)}
      </ul>
    </div>
  );
}
