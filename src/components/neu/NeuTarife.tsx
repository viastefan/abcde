"use client";

import Link from "next/link";
import { useState } from "react";
import s from "./unter.module.css";

export type Tarif = { name: string; text: string; monat: string; jahr?: string; je: string; merkmale: string[]; vorn?: boolean; ziel: string };

/** Tarife wie auf der Preisseite von raylight.app (Stefan, 30.12.2026): Karte mit Name und Preis unten, die Taste darunter, dann die Liste mit Haken. Oben wählt man monatlich oder jährlich. */
export default function NeuTarife({ tarife, hinweis, wahl, start, beliebt }: { tarife: Tarif[]; hinweis?: string; wahl?: [string, string]; start: string; beliebt: string }) {
  const [jahr, setJahr] = useState(false);
  return (
    <>
      {wahl && (
        <div className={s.wahl}>
          <p>{hinweis}</p>
          <div role="group">{wahl.map((w, i) => <button key={w} type="button" aria-pressed={jahr === (i === 1)} onClick={() => setJahr(i === 1)}>{w}</button>)}</div>
        </div>
      )}
      <div className={s.tarife} style={{ gridTemplateColumns: tarife.length < 3 ? "minmax(0, 420px)" : undefined }}>
        {tarife.map((x) => (
          <div key={x.name} className={s.spalte}>
            <div className={s.tarif} data-vorn={x.vorn || undefined}>
              <h3>{x.name}{x.vorn && tarife.length > 1 && <i>{beliebt}</i>}</h3>
              <p>{x.text}</p>
              {jahr && x.jahr && <del>{x.monat}</del>}
              <strong>{jahr && x.jahr ? x.jahr : x.monat}<span>{x.je}</span></strong>
            </div>
            <Link prefetch={false} href={x.ziel} className={x.vorn ? s.voll : s.rand}>{start}</Link>
            <ul>{x.merkmale.map((m) => <li key={m}>{m}</li>)}</ul>
          </div>
        ))}
      </div>
    </>
  );
}
