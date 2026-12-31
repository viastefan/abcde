"use client";

import { useState } from "react";
import s from "./feiertage.module.css";

export type Tag = { date: string; name: string; states: string[] | null };
const MON = ["Jan", "Feb", "März", "Apr", "Mai", "Juni", "Juli", "Aug", "Sep", "Okt", "Nov", "Dez"];
const D = (d: string) => new Date(`${d}T12:00:00Z`);
const we = (d: string) => D(d).getUTCDay() % 6 === 0;

/** Feiertage eines Landes: alle Tage offen, mit einem Klick nur die eines Bundeslands oder Kantons. Gilt jeder Tag überall (Österreich), gibt es keine Auswahl. */
export default function Feiertage({ tage, orte, wort }: { tage: Tag[]; orte: string[]; wort: string }) {
  const [ort, setOrt] = useState("");
  const sicht = ort ? tage.filter((t) => !t.states || t.states.includes(ort)) : tage, frei = sicht.filter((t) => we(t.date)).length;
  return (
    <div className={s.land}>
      <div className={s.kopf}>
        {tage.some((t) => t.states) && <label className={s.wahl}><select value={ort} onChange={(e) => setOrt(e.target.value)} aria-label={`${wort} wählen`}><option value="">{wort === "Kanton" ? "Alle Kantone" : "Alle Bundesländer"}</option>{orte.map((o) => <option key={o}>{o}</option>)}</select></label>}
        <p><b>{sicht.length}</b> Feiertage, <b>{sicht.length - frei}</b> von Montag bis Freitag</p>
      </div>
      <ul>
        {sicht.map((t) => (
          <li key={t.date + t.name} data-we={we(t.date) || undefined}>
            <time dateTime={t.date}><b>{D(t.date).getUTCDate()}</b><span>{MON[D(t.date).getUTCMonth()]}</span></time>
            <div><h3>{t.name}</h3><p>{D(t.date).toLocaleDateString("de-DE", { weekday: "long", timeZone: "UTC" })}{t.states ? "" : wort === "Kanton" ? ", alle Kantone" : ", bundesweit"}</p>{t.states && !ort && <small>{t.states.join(", ")}</small>}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
