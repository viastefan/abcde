"use client";

import { useMemo, useState } from "react";

const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

/** Kostenlose Stundenzettel-Vorlage: ausfüllen, drucken oder als Excel-Datei (CSV) laden. */
export default function StundenzettelTool() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [name, setName] = useState("");
  const [site, setSite] = useState("");

  const days = useMemo(() => {
    const n = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: n }, (_, i) => {
      const d = new Date(year, month, i + 1);
      return { n: i + 1, wd: WD[d.getDay()], weekend: d.getDay() === 0 || d.getDay() === 6 };
    });
  }, [month, year]);

  function csv() {
    const head = ["Name", name, "Objekt", site, "Monat", `${MONTHS[month]} ${year}`].join(";");
    const rows = ["Datum;Wochentag;Beginn;Ende;Pause (Min);Stunden;Bemerkung", ...days.map((d) => `${String(d.n).padStart(2, "0")}.${String(month + 1).padStart(2, "0")}.${year};${d.wd};;;;;`), "Summe;;;;;;"];
    const blob = new Blob(["\ufeff" + head + "\n\n" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Stundenzettel-${MONTHS[month]}-${year}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const monat2 = String(month + 1).padStart(2, "0");
  // Vorlage (Stefan, 23.12.2026): oben eine ruhige Leiste mit beschrifteten Feldern, darunter das Blatt so, wie es
  // aus dem Drucker kommt: Kopf mit Monat, Name und Objekt, Tabelle, zwei Felder für die Unterschrift.
  // Stil und Druck: `szt` am Ende von site-head.css. (Die alte Klasse `sz` gehörte schon der Startseite.)
  return (
    <div className="szt">
      <div className="szt-bar">
        <label className="szt-f"><span>Name</span><input placeholder="Vor- und Nachname" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
        <label className="szt-f"><span>Objekt</span><input placeholder="Wo gearbeitet wird" value={site} onChange={(e) => setSite(e.target.value)} /></label>
        <label className="szt-f szt-kurz"><span>Monat</span><select value={month} onChange={(e) => setMonth(Number(e.target.value))}>{MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}</select></label>
        <label className="szt-f szt-kurz"><span>Jahr</span><select value={year} onChange={(e) => setYear(Number(e.target.value))}>{[year - 1, year, year + 1].filter((v, i, a) => a.indexOf(v) === i).map((y) => <option key={y}>{y}</option>)}</select></label>
        <div className="szt-acts">
          <button type="button" className="szt-btn" onClick={() => window.print()}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M17 17h2a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h2" /><path d="M17 9V5a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2v4" /><path d="M7 15a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z" /></svg>
            Drucken oder als PDF
          </button>
          <button type="button" className="szt-btn alt" onClick={csv}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /><path d="M7 11l5 5l5-5" /><path d="M12 4v12" /></svg>
            Für Excel laden
          </button>
        </div>
      </div>
      <div className="szt-buehne">
        <div className="szt-blatt">
          <div className="szt-kopf">
            <div><b>Stundenzettel</b><span>{MONTHS[month]} {year}</span></div>
            <dl>
              <div><dt>Name</dt><dd>{name || "\u00a0"}</dd></div>
              <div><dt>Objekt</dt><dd>{site || "\u00a0"}</dd></div>
            </dl>
          </div>
          <table>
            <colgroup><col className="c-d" /><col className="c-t" /><col /><col /><col /><col /><col className="c-b" /></colgroup>
            <thead><tr><th>Datum</th><th>Tag</th><th>Beginn</th><th>Ende</th><th>Pause</th><th>Stunden</th><th>Bemerkung</th></tr></thead>
            <tbody>
              {days.map((d) => <tr key={d.n} className={d.weekend ? "we" : ""}><td>{String(d.n).padStart(2, "0")}.{monat2}.</td><td>{d.wd}</td><td /><td /><td /><td /><td /></tr>)}
              <tr className="sum"><th colSpan={5}>Summe</th><td /><td /></tr>
            </tbody>
          </table>
          <div className="szt-sign"><span>Unterschrift Mitarbeiter</span><span>Unterschrift Leitung</span></div>
        </div>
      </div>
    </div>
  );
}
