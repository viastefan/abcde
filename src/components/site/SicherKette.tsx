"use client";

import { useEffect, useState } from "react";

/**
 * Sicherheit (Stefan, 22.12.2026): die Prüfkette als Aufklapp-Liste links mit Laufbalken, rechts das Protokoll als Grafik.
 * Die Prüfsummen sind gekürzte Beispielwerte.
 */
type Schritt = { nr: string; title: string; text: string };
const ZEILEN: [string, string, string][] = [["06:02", "Schicht gestartet", "a3f1"], ["09:30", "Pause", "7c2e"], ["11:48", "Foto", "e90b"], ["14:02", "Schicht beendet", "41d7"]];

export default function SicherKette({ schritte }: { schritte: Schritt[] }) {
  const [n, setN] = useState(0);
  useEffect(() => { const id = setTimeout(() => setN((x) => (x + 1) % schritte.length), 6000); return () => clearTimeout(id); }, [n, schritte.length]);
  return (
    <section className="skt">
      <h2 className="skt-h">So funktioniert die Kette.</h2>
      <div className="skt-rahmen">
        <i className="skt-eck" aria-hidden /><i className="skt-eck" aria-hidden /><i className="skt-eck" aria-hidden /><i className="skt-eck" aria-hidden />
        <div className="skt-liste">
          {schritte.map((s, i) => (
            <button key={s.nr} type="button" className={`skt-z${i === n ? " is-on" : ""}`} aria-expanded={i === n} onClick={() => setN(i)}>
              <span className="skt-nr">0{s.nr}</span>
              <span className="skt-tx"><b>{s.title}</b><span className="skt-auf"><span>{s.text}</span></span></span>
              {i === n ? <i className="skt-lauf" key={n} aria-hidden /> : null}
            </button>
          ))}
        </div>
        <div className={`skt-bild is-${n}`} aria-hidden>
          <i className="mu mu-himmel" />
          <ol className="skt-prot">
            {ZEILEN.map(([z, was, h], i) => (
              <li key={z} className={n === 2 && i >= 2 ? "is-bruch" : ""}>
                <time>{z}</time><strong>{was}</strong><code>{h}…</code>
              </li>
            ))}
          </ol>
          <p className="skt-status">{n === 2 ? "Kette gerissen bei 11:48" : "Kette geprüft — lückenlos"}</p>
        </div>
      </div>
    </section>
  );
}
