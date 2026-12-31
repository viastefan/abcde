"use client";

import { useMemo, useState } from "react";
import s from "./zettel.module.css";

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const zwei = (n: number) => String(n).padStart(2, "0");

/** Stundenzettel-Vorlage: links ausfüllen, rechts entsteht das Blatt genau so, wie es aus dem Drucker kommt. Drucken und Excel (CSV) laufen im Browser, nichts wird übertragen. */
export default function Zettel() {
  const jetzt = new Date();
  const [m, setM] = useState(jetzt.getMonth()), [j, setJ] = useState(jetzt.getFullYear()), [name, setName] = useState(""), [ort, setOrt] = useState("");
  const jahre = [jetzt.getFullYear() - 1, jetzt.getFullYear(), jetzt.getFullYear() + 1];
  const tage = useMemo(() => Array.from({ length: new Date(j, m + 1, 0).getDate() }, (_, i) => { const d = new Date(j, m, i + 1).getDay(); return { n: i + 1, wt: WT[d], we: d === 0 || d === 6 }; }), [j, m]);
  const blaettern = (r: number) => { const d = new Date(j, m + r, 1); if (jahre.includes(d.getFullYear())) { setM(d.getMonth()); setJ(d.getFullYear()); } };
  const csv = () => {
    const z = (x: string) => `"${x.replace(/"/g, '""')}"`; // sonst verschiebt ein Semikolon im Namen die Spalten
    const kopf = ["Name", z(name), "Objekt", z(ort), "Monat", `${MONATE[m]} ${j}`].join(";");
    const zeilen = ["Datum;Wochentag;Beginn;Ende;Pause (Min);Stunden;Bemerkung", ...tage.map((d) => `${zwei(d.n)}.${zwei(m + 1)}.${j};${d.wt};;;;;`), "Summe;;;;;;"];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + kopf + "\n\n" + zeilen.join("\n")], { type: "text/csv;charset=utf-8" }));
    a.download = `Stundenzettel-${MONATE[m]}-${j}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <div className={s.buehne}>
      <div className={s.form}>
        <label className={s.feld}><input placeholder=" " value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} /><span>Vor- und Nachname</span></label>
        <label className={s.feld}><input placeholder=" " value={ort} onChange={(e) => setOrt(e.target.value)} maxLength={60} /><span>Objekt</span></label>
        <div className={s.monat}>
          <button type="button" aria-label="Monat zurück" onClick={() => blaettern(-1)} disabled={m === 0 && j === jahre[0]} />
          <b aria-live="polite">{MONATE[m]} {j}</b>
          <button type="button" aria-label="Monat vor" onClick={() => blaettern(1)} disabled={m === 11 && j === jahre[2]} />
        </div>
        <button type="button" className={s.drucken} onClick={() => window.print()}>Drucken oder als PDF</button>
        <button type="button" className={s.excel} onClick={csv}>Für Excel laden</button>
      </div>
      <div className={s.tisch}>
        <div className={`${s.blatt} szt-blatt`}>{/* szt-blatt: die Druckregeln der Website blenden alles andere aus */}
          <header><div><b>Stundenzettel</b><span>{MONATE[m]} {j}</span></div><dl><div><dt>Name</dt><dd>{name || "\u00a0"}</dd></div><div><dt>Objekt</dt><dd>{ort || "\u00a0"}</dd></div></dl></header>
          <table>
            <thead><tr>{["Datum", "Tag", "Beginn", "Ende", "Pause", "Stunden", "Bemerkung"].map((x) => <th key={x}>{x}</th>)}</tr></thead>
            <tbody>{tage.map((d) => <tr key={d.n} data-we={d.we || undefined}><td>{zwei(d.n)}.{zwei(m + 1)}.</td><td>{d.wt}</td><td /><td /><td /><td /><td /></tr>)}<tr><th colSpan={5}>Summe</th><td /><td /></tr></tbody>
          </table>
          <footer><span>Unterschrift Mitarbeiter</span><span>Unterschrift Leitung</span></footer>
        </div>
      </div>
    </div>
  );
}
