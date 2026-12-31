import type { CSSProperties } from "react";
import Link from "next/link";
import { GARANTIE_PARAGRAPHEN } from "@/components/Garantie";
import { SFlach } from "@/components/Logo";
import g from "./seite.module.css";
import s from "./sicher.module.css";

/** Die Garantie als Urkunde: ein weißes Blatt, vier Klauseln zum Aufklappen (Stefan, 31.12.2026: „weniger Inhalt"), oben rechts das Siegel, das sich zuzieht. */
export function Urkunde() {
  return (
    <article className={s.urkunde}>
      <h3>Dein Arbeitsprotokoll ist fälschungssicher.</h3>
      <div>{GARANTIE_PARAGRAPHEN.map((x) => <details key={x.nr}><summary><h4><span>{x.nr}</span> {x.title}</h4><i aria-hidden /></summary><p>{x.text}</p></details>)}</div>
      <i className={s.siegel} aria-hidden><svg viewBox="0 0 120 120" fill="none"><circle cx="60" cy="60" r="60" /><circle data-lauf pathLength={1} cx="60" cy="60" r="30" transform="rotate(-90 60 60)" /></svg><SFlach /></i>
    </article>
  );
}

/** „Wo deine Daten liegen", klein auf der Sicherheitsseite: Ort groß, Kreise, die von ihm ausgehen, drei Tatsachen, ein Weg zur ganzen Liste. */
export function DatenKlein() {
  return (
    <div className={s.klein} id="daten">
      <div className={s.ort}><h2>Frankfurt am Main.</h2><p>Hier liegen deine Daten und Dateien.</p><i aria-hidden><u /><u /><u /></i></div>
      <div className={s.fakten}>
        <p><b>Keine Werbung.</b>Wir verkaufen nichts und nutzen deine Daten nicht für Werbung.</p>
        <p><b>Die KI fragt vorher.</b>Ohne deine Erlaubnis geht nichts an ein Sprachmodell.</p>
        <p><b>Du nimmst alles mit.</b>Als PDF oder CSV, oder du löschst dein Konto selbst.</p>
        <Link prefetch={false} href="/daten" className={g.zweite}>Alle Dienstleister ansehen</Link>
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
