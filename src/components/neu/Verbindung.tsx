"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import BrandLogo, { BRAND_NAME } from "@/components/BrandLogo";
import { SFlach } from "@/components/Logo";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import { gesicht } from "./Gesichter";
import { Haken } from "./Szenen";
import s from "./verbindung.module.css";

/**
 * Kopf der Konnektoren-Seite (neu am 02.01.2027; Stefan: „Grafik schneller und mehr Aufwand, die Logos anklicken können"). Links ein Satz in der eigenen KI, rechts steht das Ergebnis sofort in einer echten Ansicht von Stundello:
 * Dienstplan, Aufgaben, Ansage ans Team, Bericht. Eine Runde dauert rund vier Sekunden. Ein Klick auf ein Zeichen springt dorthin und bleibt eine Weile stehen. Namen, Orte und Zahlen sind Beispiele.
 */
const FOLGE = [
  { id: "claude", ton: "#d97757", satz: "Lena morgen von 8 bis 12 in die Praxis Dr. Sommer.", werk: "stundello_schedule_create", ort: "Plan", zusatz: "Morgen", fertig: "Eingetragen. Lena weiß Bescheid." },
  { id: "openai", ton: "#141414", satz: "Leg für die Kita an: Glastür innen putzen, bis Freitag.", werk: "stundello_task_create", ort: "Aufgaben", zusatz: "Kita Sonnenhof", fertig: "Angelegt, fällig am Freitag." },
  { id: "gemini", ton: "#7d6bd6", satz: "Sag dem Team: Am Montag starten wir eine Stunde später.", werk: "stundello_announcement_create", ort: "Ansagen", zusatz: "Ganzes Team", fertig: "Gesendet, nach deinem Ja." },
  { id: "meta", ton: "#0866ff", satz: "Mach mir den Bericht für das Büro am Stadtpark fertig.", werk: "stundello_report_create", ort: "Berichte", zusatz: "Dezember", fertig: "Fertig, das PDF liegt bereit." },
] as const;
const Gesicht = ({ n }: { n: string }) => <i className={s.gesicht} style={gesicht(n)} />;
const i = (n: number) => ({ "--i": n }) as CSSProperties;

/** Der Tag von 6 bis 18 Uhr. */
const TAG: [string, [von: number, bis: number, wo: string, neu?: boolean][]][] = [["Marco", [[7, 11, "Büro"]]], ["Lena", [[8, 12, "Praxis", true]]], ["Kerstin", [[6, 9, "Kita"], [13, 16, "Praxis"]]], ["Anna", [[12, 17, "Autohaus"]]]];
const ZIEL: ReactNode[] = [
  <div key="plan" className={s.plan}>
    <p>{[6, 9, 12, 15, 18].map((h) => <small key={h}>{String(h).padStart(2, "0")}</small>)}</p>
    {TAG.map(([n, b]) => <div key={n}><Gesicht n={n} /><span>{b.map(([von, bis, wo, neu]) => <u key={von} data-neu={neu || undefined} style={{ left: `${((von - 6) / 12) * 100}%`, width: `${((bis - von) / 12) * 100}%` }}>{wo}</u>)}</span></div>)}
  </div>,
  <div key="aufgaben" className={s.zeilen}>
    <div data-neu><em data-leer /><span><b>Glastür innen putzen</b><small>Bis Freitag</small></span><Gesicht n="Kerstin" /></div>
    {[["Waschbecken Gruppe 2", "Erledigt, 09:12", true, "Kerstin"], ["Boden im Flur wischen", "Erledigt, 08:40", true, "Anna"], ["Mülleimer leeren", "Heute", false, "Kerstin"]].map(([h, p, da, n]) => <div key={String(h)}><em data-leer={!da || undefined}>{da && <Haken />}</em><span><b>{h}</b><small>{p}</small></span><Gesicht n={String(n)} /></div>)}
  </div>,
  <div key="ansage" className={s.ansage}>
    <div data-neu><Gesicht n="Petra" /><span><b>Am Montag starten wir eine Stunde später.</b><small>Petra, an alle</small></span></div>
    <p>{["Lena", "Marco", "Kerstin", "Anna", "Jonas", "Amir"].map((n, k) => <span key={n} style={i(k)}><Gesicht n={n} /><em><Haken /></em><small>{n}</small></span>)}</p>
  </div>,
  <div key="bericht" className={s.bericht}>
    <div data-neu><header><span><b>Kunden-Bericht</b><small>Büro am Stadtpark</small></span><em>PDF</em></header>{[["Einsätze", "22"], ["Stunden", "88,0"], ["Kontrollen", "4"], ["Fotos", "31"]].map(([a, b], k) => <p key={a} style={i(k)}><span>{a}</span><b>{b}</b></p>)}</div>
  </div>,
];

export default function Verbindung() {
  const { ref, visible } = useInView<HTMLDivElement>(0.25);
  const [n, setN] = useState(0), [k, setK] = useState(0), fest = useRef(0);
  const x = FOLGE[n], worte = x.satz.split(" "), stufe = Math.max(0, k - worte.length); // 1 Werkzeug, 2 angekommen
  useEffect(() => {
    if (prefersReducedMotion()) { setK(99); return; }
    if (!visible) return;
    const w = setTimeout(() => { if (stufe > 2) { setK(0); setN((v) => (v + 1) % FOLGE.length); } else setK((v) => v + 1); }, k === 0 ? 240 : k < worte.length ? 42 : stufe === 0 ? 260 : stufe === 1 ? 420 : stufe === 2 ? Math.max(2100, fest.current - Date.now()) : 60);
    return () => clearTimeout(w);
  }, [visible, k, n, stufe, worte.length]);
  const waehle = (j: number) => { fest.current = Date.now() + 9000; setN(j); setK(prefersReducedMotion() ? 99 : 0); };
  return (
    <div ref={ref} className={s.buehne} data-stufe={Math.min(2, stufe)} style={{ "--ton": x.ton } as CSSProperties}>
      <div className={s.ki}>
        <header>
          <div role="group" aria-label="KI wählen" style={{ "--n": n } as CSSProperties}><i aria-hidden />{FOLGE.map((f, j) => <button key={f.id} type="button" aria-pressed={j === n} aria-label={BRAND_NAME[f.id]} title={BRAND_NAME[f.id]} onClick={() => waehle(j)} style={{ color: f.ton }}><BrandLogo id={f.id} size={22} /></button>)}</div>
          <b>{BRAND_NAME[x.id]}</b>
        </header>
        <p aria-label={x.satz}>{worte.map((w, j) => <span key={`${n}${j}`} aria-hidden data-da={j < k || undefined}>{w}</span>)}</p>
        <div className={s.werk} data-da={stufe > 0 || undefined} aria-hidden><i><SFlach /></i><code>{x.werk}</code><em data-da={stufe > 1 || undefined}><Haken /></em></div>
        <div className={s.antwort} data-da={stufe > 1 || undefined} aria-hidden><i style={{ color: x.ton }}><BrandLogo id={x.id} size={18} /></i>{x.fertig}</div>
        <div className={s.feld} aria-hidden><span>Nachricht an {BRAND_NAME[x.id]}</span><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg></i></div>
      </div>
      <i className={s.strahl} aria-hidden><u /></i>
      <div className={s.ziel} aria-hidden>
        <header><SFlach /><b>{x.ort}</b><small>{x.zusatz}</small></header>
        <div key={n} className={s.szene}>{ZIEL[n]}</div>
      </div>
    </div>
  );
}
