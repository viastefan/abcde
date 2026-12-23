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

  return (
    <div className="sz">
      <style>{`
        .sz{margin:24px 0}
        .sz-bar{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:16px}
        .sz-bar input,.sz-bar select{padding:12px 14px;border:1px solid #d6dae6;border-radius:12px;font:inherit;background:#fff;color:#0d1742;outline:none}
        .sz-btn{padding:12px 18px;border-radius:12px;border:0;background:#0d1742;color:#fff;font-weight:700;cursor:pointer}
        .sz-btn.alt{background:#eef0f7;color:#0d1742}
        .sz table{width:100%;border-collapse:collapse;font-size:14px}
        .sz th,.sz td{border:1px solid #cfd4e3;padding:7px 8px;text-align:left}
        .sz th{background:#f3f4fa}
        .sz tr.we td{background:#f7f7fb;color:#8a90a8}
        .sz-head{display:none;margin-bottom:10px;font-weight:700}
        .sz-sign{display:none;margin-top:36px;gap:40px}
        .sz-sign span{flex:1;border-top:1px solid #0d1742;padding-top:6px;font-size:13px}
        @media print{
          body *{visibility:hidden}
          .sz,.sz *{visibility:visible}
          .sz{position:absolute;inset:0;margin:0;padding:16mm}
          .sz-bar{display:none}.sz-head{display:block}.sz-sign{display:flex}
          .sz td{height:7.4mm}
        }
      `}</style>
      <div className="sz-bar">
        <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
        <input placeholder="Objekt" value={site} onChange={(e) => setSite(e.target.value)} aria-label="Objekt" />
        <select value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="Monat">{MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}</select>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Jahr">{[year - 1, year, year + 1].filter((v, i, a) => a.indexOf(v) === i).map((y) => <option key={y}>{y}</option>)}</select>
        <button className="sz-btn" onClick={() => window.print()}>Drucken / als PDF</button>
        <button className="sz-btn alt" onClick={csv}>Für Excel laden</button>
      </div>
      <div className="sz-head">Stundenzettel {MONTHS[month]} {year}{name && ` · ${name}`}{site && ` · ${site}`}</div>
      <div className="sz-tab">
      <table>
        <thead><tr><th>Datum</th><th>Tag</th><th>Beginn</th><th>Ende</th><th>Pause</th><th>Stunden</th><th>Bemerkung</th></tr></thead>
        <tbody>
          {days.map((d) => <tr key={d.n} className={d.weekend ? "we" : ""}><td>{String(d.n).padStart(2, "0")}.{String(month + 1).padStart(2, "0")}.</td><td>{d.wd}</td><td /><td /><td /><td /><td /></tr>)}
          <tr><th colSpan={5}>Summe</th><td /><td /></tr>
        </tbody>
      </table>
      </div>
      <div className="sz-sign"><span>Unterschrift Mitarbeiter</span><span>Unterschrift Leitung</span></div>
    </div>
  );
}
