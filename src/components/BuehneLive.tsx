"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Bedienbare Karten für die Admin-Bühne (Stefan, 16.12.2026): Kalender, Chat, Aufgaben und Übersicht
 * sind keine Bilder mehr, sondern echte Elemente. Alles lässt sich antippen, während die Szene weiterläuft.
 * Jede Eingabe ruft `touch` auf; die Bühne hält dann das automatische Umschalten kurz an.
 */
type Touch = () => void;

/* ───────── Kalender ───────── */
const WT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
// 1. Dezember 2026 ist ein Dienstag → Spalte eines Tages d (Mo = 0) ist d % 7
const wtIndex = (d: number) => d % 7;
const DOTS: Record<number, string[]> = {
  16: ["r", "b", "p"], 17: ["r", "s", "b"], 18: ["s", "p", "b"], 21: ["s", "p", "b"], 22: ["r", "p", "b"],
  23: ["s", "p", "b"], 24: ["r", "s", "b"], 25: ["s", "p", "b"], 28: ["s", "p", "b"], 29: ["r", "p", "b"],
};
const EINSAETZE = [
  { z: "07:00", t: "Wartezimmer reinigen" },
  { z: "09:30", t: "Behandlungsräume wischen" },
  { z: "14:00", t: "Konferenzraum vorbereiten" },
];
const MONATE = Array.from({ length: 31 }, (_, i) => i + 1);

export function KalenderLive({ touch }: { touch: Touch }) {
  const [ans, setAns] = useState<0 | 1 | 2>(2);
  const [tag, setTag] = useState(16);
  const pick = (d: number) => { touch(); setTag(d); };
  const woche = (() => {
    const mo = tag - wtIndex(tag);
    return Array.from({ length: 7 }, (_, i) => {
      const d = mo + i;
      return { d: d < 1 ? d + 30 : d > 31 ? d - 31 : d, aus: d < 1 || d > 31, echt: d >= 1 && d <= 31 ? d : 0 };
    });
  })();
  const liste = (
    <ul className="bzl-liste">
      {(DOTS[tag] ? EINSAETZE : []).map((e) => (
        <li key={e.z}><span>{e.z}</span><b>{e.t}</b><small>Praxis Dr. Sommer</small></li>
      ))}
      {!DOTS[tag] && <li className="is-leer"><b>Kein Einsatz an diesem Tag</b></li>}
    </ul>
  );
  return (
    <div className="bzl bzl-cal">
      <div className="bzl-seg" role="tablist">
        <i style={{ transform: `translateX(${ans * 100}%)` }} />
        {["Tag", "Woche", "Monat"].map((n, i) => (
          <button key={n} type="button" role="tab" aria-selected={ans === i} className={ans === i ? "is-on" : ""} onClick={() => { touch(); setAns(i as 0 | 1 | 2); }}>{n}</button>
        ))}
      </div>
      <div className="bzl-cal-body">
        {ans === 2 && (
          <div className="bzl-mon">
            {WT.map((w) => <span key={w} className="bzl-wt">{w}</span>)}
            <button type="button" className="bzl-d is-aus" tabIndex={-1} aria-hidden>30</button>
            {MONATE.map((d) => (
              <button key={d} type="button" className={`bzl-d${d === tag ? " is-tag" : ""}`} onClick={() => pick(d)}>
                <span>{d}</span>
                <em>{(DOTS[d] || []).map((k, i) => <i key={i} className={`k-${k}`} />)}</em>
              </button>
            ))}
            {[1, 2, 3].map((d) => <button key={`n${d}`} type="button" className="bzl-d is-aus" tabIndex={-1} aria-hidden>{d}</button>)}
          </div>
        )}
        {ans !== 2 && (
          <>
            {ans === 1 && (
              <div className="bzl-wk">
                {woche.map((w, i) => (
                  <button key={i} type="button" disabled={w.aus} className={`bzl-wd${w.echt === tag ? " is-tag" : ""}${w.aus ? " is-aus" : ""}`} onClick={() => w.echt && pick(w.echt)}>
                    <small>{WT[i]}</small><span>{w.d}</span>
                  </button>
                ))}
              </div>
            )}
            {ans === 0 && <h4 className="bzl-tag">{WT[wtIndex(tag)]}, {tag}. Dezember</h4>}
            {liste}
          </>
        )}
      </div>
    </div>
  );
}

/* ───────── Chat ───────── */
type Msg = { me: boolean; t: string; z: string };
const ANTW = ["Ja, das schaffe ich heute noch.", "Alles klar, bis gleich.", "Mache ich, melde mich danach.", "Super, danke dir."];
const jetzt = () => new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

export function ChatLive({ touch }: { touch: Touch }) {
  const [msgs, setMsgs] = useState<Msg[]>([
    { me: false, t: "Praxis ist fertig, Fotos sind drin.", z: "10:54" },
    { me: true, t: "Super, danke dir. Schaffst du heute noch das Büro?", z: "11:02" },
  ]);
  const [txt, setTxt] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const nr = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const senden = () => {
    const v = txt.trim();
    touch();
    if (!v) return;
    setTxt("");
    setMsgs((m) => [...m.slice(-3), { me: true, t: v, z: jetzt() }]);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      touch();
      setMsgs((m) => [...m.slice(-3), { me: false, t: ANTW[nr.current++ % ANTW.length], z: jetzt() }]);
    }, 1500);
  };
  return (
    <div className="bzl bzl-chat">
      <header>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/kugel/p03.webp" alt="" draggable={false} />
        <span><b>Kerstin Beispiel</b><small>Team</small></span>
      </header>
      <div className="bzl-msgs">
        <small className="bzl-heute">Heute</small>
        {msgs.map((m, i) => (
          <p key={`${i}-${m.t}`} className={m.me ? "is-me" : ""}>{m.t}<time>{m.z}</time></p>
        ))}
      </div>
      <form className="bzl-in" onSubmit={(e) => { e.preventDefault(); senden(); }}>
        <input value={txt} onChange={(e) => { touch(); setTxt(e.target.value); }} onFocus={touch} maxLength={90} placeholder="Nachricht schreiben" aria-label="Nachricht" enterKeyHint="send" autoComplete="off" />
        <button type="submit" aria-label="Senden">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5" /><path d="M5 12l7-7 7 7" /></svg>
        </button>
      </form>
    </div>
  );
}

/* ───────── Aufgaben + Übersicht (teilen sich den Stand) ───────── */
export type Aufgabe = { t: string; done: number; of: number };
export const AUFGABEN0: Aufgabe[] = [
  { t: "Wartezimmer reinigen", done: 1, of: 3 },
  { t: "Behandlungsräume wischen", done: 0, of: 2 },
  { t: "Konferenzraum vorbereiten", done: 0, of: 2 },
];

export function AufgabenLive({ liste, setListe, touch }: { liste: Aufgabe[]; setListe: (f: (l: Aufgabe[]) => Aufgabe[]) => void; touch: Touch }) {
  const tick = (i: number) => {
    touch();
    setListe((l) => l.map((a, k) => (k === i ? { ...a, done: a.done >= a.of ? 0 : a.done + 1 } : a)));
  };
  return (
    <div className="bzl bzl-auf">
      <h4>Aufgaben</h4>
      <ul>
        {liste.map((a, i) => {
          const fertig = a.done >= a.of;
          return (
            <li key={a.t}>
              <button type="button" className={`bzl-ck${fertig ? " is-ok" : ""}`} onClick={() => tick(i)} aria-label={fertig ? "Zurücksetzen" : "Bereich abhaken"}>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              </button>
              <span><b>{a.t}</b><small>Praxis Dr. Sommer</small></span>
              <em>{a.done}/{a.of}</em>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function UebersichtLive({ liste, touch }: { liste: Aufgabe[]; touch: Touch }) {
  const gesamt = liste.reduce((s, a) => s + a.of, 0);
  const fertig = liste.reduce((s, a) => s + a.done, 0);
  const offen = gesamt - fertig;
  const R = 40, U = 2 * Math.PI * R;
  return (
    <div className="bzl bzl-ueb" onClick={touch}>
      <div className="bzl-ring">
        <svg viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r={R} className="t" />
          <circle cx="50" cy="50" r={R} className="p" strokeDasharray={`${(fertig / gesamt) * U} ${U}`} transform="rotate(-90 50 50)" />
        </svg>
        <b>{fertig}/{gesamt}</b>
      </div>
      <div className="bzl-ueb-t">
        <h4>{offen === 0 ? "Alles erledigt" : `Noch ${offen} offen`}</h4>
        <small>{fertig} von {gesamt} Bereichen erledigt</small>
      </div>
      <div className="bzl-ueb-o">
        <span className="bzl-ueb-foto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/m/einsatz-anfahrt-1.webp" alt="" draggable={false} />
          <i aria-hidden>
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18" /><path d="M9 8h1" /><path d="M9 12h1" /><path d="M9 16h1" /><path d="M14 8h1" /><path d="M14 12h1" /><path d="M14 16h1" /><path d="M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16" /></svg>
          </i>
        </span>
        <span className="bzl-ueb-n"><b>Praxis Dr. Sommer</b><span className="bzl-ueb-bar"><u style={{ width: `${(fertig / gesamt) * 100}%` }} /></span></span>
        <em>{fertig}/{gesamt}</em>
      </div>
    </div>
  );
}
