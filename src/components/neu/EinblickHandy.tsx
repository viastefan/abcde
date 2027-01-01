"use client";

import { useState, type CSSProperties } from "react";
import { gesicht } from "./Gesichter";
import type { Ansicht, AppTexte } from "./NeuApp";
import { ANSICHTEN } from "./NeuApp";
import s from "./einblickhandy.module.css";

/**
 * Das Büro am Handy (Einblick.tsx; Stefan, 01.01.2027: „gescheiter abändern"). Statt eines abgeschnittenen Bildschirmfotos vier gebaute Ansichten in lesbarer Größe:
 * Heute mit Zeitleiste je Person, Plan mit dem offenen Einsatz zum Einteilen, Team mit den Stunden im Monat, Objekte mit Foto. Dieselben Beispielwerte wie im Fenster am Rechner (NeuApp.tsx).
 */
const LEUTE = ["Marco", "Kerstin", "Petra", "Lena"] as const;
const HEUTE: { wo: string; dauer: string; art: "live" | "fertig" | "geplant"; zeit: [von: number, bis: number, jetzt?: boolean][] }[] = [
  { wo: "Büro am Stadtpark", dauer: "4 h 17 min", art: "live", zeit: [[6, 8], [11.35, 13.63, true]] },
  { wo: "Kita Sonnenhof", dauer: "3 h 30 min", art: "fertig", zeit: [[6.93, 10.43]] },
  { wo: "Praxis Dr. Sommer", dauer: "2 h 00 min", art: "geplant", zeit: [[8.5, 10.5], [13, 14]] },
  { wo: "Praxis Dr. Sommer", dauer: "2 h 30 min", art: "geplant", zeit: [[6.5, 9], [13, 15]] },
];
const PLAN: [string, number[]][] = [["11–15", [0, 1, 2, 3, 4]], ["07–10", [0, 2, 4]], ["13–14", [0, 1, 3]], ["15–17", [0, 1, 2, 3]]];
const STUNDEN = [["Marco", 128], ["Kerstin", 96.5], ["Petra", 74], ["Lena", 142.5]] as const;
const ORTE = [["Praxis Dr. Sommer", "praxis", "13:00 – 15:00", "geplant", ["Petra", "Lena"]], ["Büro am Stadtpark", "buero", "11:21 – 15:00", "live", ["Marco"]], ["Kita Sonnenhof", "kita", "06:56 – 10:26", "fertig", ["Kerstin"]]] as const;
const ort = (h: number) => ((h - 6) / 12) * 100;
const Haken = () => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3.5 8.5 6.7 11.5 12.5 5" /></svg>;
const Gesicht = ({ n }: { n: string }) => <i className={s.gesicht} style={gesicht(n)} aria-hidden />;

export default function EinblickHandy({ t, locale, ansicht, beruehrt }: { t: AppTexte; locale: string; ansicht: Ansicht; /** jemand greift hinein: nicht mehr von selbst weiterblättern */ beruehrt: () => void }) {
  const [zu, setZu] = useState(false);
  const tag = (i: number, form: "short" | "long" = "short") => new Intl.DateTimeFormat(locale, { weekday: form, timeZone: "UTC" }).format(Date.UTC(2026, 11, 28 + i)).replace(".", "");
  const monat = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(Date.UTC(2026, 11, 28)), zahl = (n: number) => n.toLocaleString(locale, { minimumFractionDigits: 1 });
  const art = { live: t.einsatz, fertig: t.fertig, geplant: t.geplant };
  const teile = {
    heute: <>
      <header><b>{t.teamheute}</b><span data-live><i />{t.live.replace("{n}", "1")}</span></header>
      <div className={s.liste}>{HEUTE.map((x, i) => (
        <div key={LEUTE[i]} className={s.person}>
          <Gesicht n={LEUTE[i]} /><p><b>{LEUTE[i]}</b><small>{x.wo}</small></p><span>{x.dauer}<small data-art={x.art}>{art[x.art]}</small></span>
          <div className={s.leiste} aria-hidden>{x.zeit.map(([a, b, j]) => <u key={a} data-jetzt={j || undefined} data-plan={a >= 13 || undefined} style={{ left: `${ort(a)}%`, width: `${ort(b) - ort(a)}%` }} />)}</div>
        </div>
      ))}</div>
      <footer><p><small>{t.gearbeitet}</small><b>12 h 17 min</b></p><p><small>{t.lohn}</small><b>{(196.53).toLocaleString(locale, { style: "currency", currency: "EUR" })}</b></p></footer>
    </>,
    plan: <>
      <header><b>{t.plan}</b><span>28.12. – 01.01.</span></header>
      <div className={s.woche}><i />{[0, 1, 2, 3, 4].map((d) => <small key={d} data-heute={d === 0 || undefined}>{tag(d)}</small>)}
        {PLAN.map(([z, tage], i) => [<Gesicht key={LEUTE[i]} n={LEUTE[i]} />, ...[0, 1, 2, 3, 4].map((d) => { const offen = i === 3 && d === 4; return <u key={`${i}-${d}`} data-ton={tage.includes(d) ? i : undefined} data-offen={offen && !zu || undefined} data-neu={offen && zu || undefined}>{tage.includes(d) || offen ? z : ""}</u>; })])}
      </div>
      <div className={s.offen} data-zu={zu || undefined}><p><b>Kita Sonnenhof</b><small>{tag(4, "long")}, 15 – 17</small></p><button type="button" disabled={zu} onClick={() => { beruehrt(); setZu(true); }}>{zu ? <><Haken />Lena</> : t.einteilen}</button></div>
    </>,
    team: <>
      <header><b>{t.team}</b><span>{monat}</span></header>
      <div className={s.liste}>{STUNDEN.map(([n, h]) => <div key={n} className={s.person} data-stunden><Gesicht n={n} /><p><b>{n}</b></p><span>{zahl(h)} h</span><div className={s.leiste} aria-hidden><u style={{ left: 0, width: `${(h / 160) * 100}%` }} /></div></div>)}</div>
      <footer><p><small>{t.gearbeitet}</small><b>{zahl(441)} h</b></p></footer>
    </>,
    objekte: <>
      <header><b>{t.objekte}</b><span>{t.heute}</span></header>
      <div className={s.orte}>{ORTE.map(([n, b, z, a, wer]) => (
        <div key={b}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/media/neu/app/raum-${b}.webp`} alt="" loading="lazy" draggable={false} /><p><b>{n}</b><small>{z}</small><em data-art={a}>{art[a]}</em></p><span>{wer.map((w) => <Gesicht key={w} n={w} />)}</span></div>
      ))}</div>
    </>,
  } satisfies Record<Ansicht, unknown>;
  return <div className={s.handy}>{ANSICHTEN.map((a, i) => <div key={a} className={s.ansicht} data-da={a === ansicht || undefined} inert={a !== ansicht} style={{ "--i": i } as CSSProperties}>{teile[a]}</div>)}</div>;
}
