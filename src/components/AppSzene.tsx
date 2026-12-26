"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Gestaltete App-Ausschnitte statt Live-Fenster (Stefan, 16.12.2026): dieselbe
 * Bildsprache wie die App, aber aufgeräumt und groß, damit man sofort sieht,
 * was gemeint ist. Beispieldaten, keine echten Konten. Entworfen auf 560 × 510,
 * skaliert auf die Breite der Spalte.
 */
const W = 560;
const H = 440;

type Lang = "de" | "en" | "pl" | "ru";
const TX: Record<Lang, Record<string, string>> = {
  de: { team: "Team", map: "Karte", live: "live", on: "Im Einsatz", pause: "Pause", soon: "Kommt noch", from: "ab", min: "Min.", material: "Material", low: "Bald leer", reorder: "2 nachbestellen", sheet: "Stundenzettel", auto: "Automatisch erfasst", sum: "Summe", mo: "Mo", tu: "Di", we: "Mi", today: "Heute", self: "Selbst im Einsatz?", selfp: "Tippe auf Start, wir finden das Objekt, an dem du gerade bist.", start: "Schicht starten", tasks: "Aufgaben", t1: "Wartezimmer + Empfang reinigen", t2: "Behandlungsräume wischen", t3: "Konferenzraum vorbereiten", glass: "Glasreiniger", san: "Sanitärreiniger", bags: "Müllbeutel", cloths: "Mikrofasertücher", ex: "Beispieldaten", rep: "Material melden", sent: "Gemeldet", soap: "Seife", sendb: "Melden", t4: "Büros saugen", prog: "Heute erledigt" },
  en: { team: "Team", map: "Map", live: "live", on: "On shift", pause: "Break", soon: "Arriving", from: "from", min: "min", material: "Supplies", low: "Running low", reorder: "Reorder 2", sheet: "Timesheet", auto: "Recorded automatically", sum: "Total", mo: "Mon", tu: "Tue", we: "Wed", today: "Today", self: "Working yourself?", selfp: "Tap start, we find the site you are at.", start: "Start shift", tasks: "Tasks", t1: "Clean waiting room + reception", t2: "Mop treatment rooms", t3: "Prepare conference room", glass: "Glass cleaner", san: "Sanitary cleaner", bags: "Bin bags", cloths: "Microfibre cloths", ex: "Sample data", rep: "Report supplies", sent: "Reported", soap: "Soap", sendb: "Report", t4: "Vacuum offices", prog: "Done today" },
  pl: { team: "Zespół", map: "Mapa", live: "na żywo", on: "W pracy", pause: "Przerwa", soon: "Dojdzie", from: "od", min: "min", material: "Materiały", low: "Kończy się", reorder: "Zamów 2", sheet: "Karta czasu", auto: "Rejestrowane automatycznie", sum: "Suma", mo: "Pn", tu: "Wt", we: "Śr", today: "Dziś", self: "Pracujesz sam?", selfp: "Dotknij start, znajdziemy obiekt, w którym jesteś.", start: "Rozpocznij zmianę", tasks: "Zadania", t1: "Poczekalnia + recepcja", t2: "Mycie gabinetów", t3: "Przygotuj salę konferencyjną", glass: "Płyn do szyb", san: "Środek sanitarny", bags: "Worki na śmieci", cloths: "Ściereczki z mikrofibry", ex: "Dane przykładowe", rep: "Zgłoś materiały", sent: "Zgłoszono", soap: "Mydło", sendb: "Zgłoś", t4: "Odkurzanie biur", prog: "Dziś wykonano" },
  ru: { team: "Команда", map: "Карта", live: "онлайн", on: "На смене", pause: "Перерыв", soon: "Придёт", from: "с", min: "мин", material: "Материалы", low: "Скоро кончится", reorder: "Заказать 2", sheet: "Табель", auto: "Учёт автоматически", sum: "Итого", mo: "Пн", tu: "Вт", we: "Ср", today: "Сегодня", self: "Работаете сами?", selfp: "Нажмите старт, мы найдём объект, где вы находитесь.", start: "Начать смену", tasks: "Задачи", t1: "Приёмная + ресепшн", t2: "Мытьё кабинетов", t3: "Подготовить переговорную", glass: "Средство для стёкол", san: "Санитарное средство", bags: "Мусорные пакеты", cloths: "Салфетки из микрофибры", ex: "Пример данных", rep: "Сообщить о материалах", sent: "Отправлено", soap: "Мыло", sendb: "Отправить", t4: "Пылесосить офисы", prog: "Сегодня выполнено" },
};

const Av = ({ n, c }: { n: string; c: string }) => <span className="ak-av" style={{ background: c }}>{n}</span>;

function Live({ x }: { x: Record<string, string> }) {
  const rows = [
    { n: "M", c: "#e9b896", name: "Marco", obj: "Büro am Stadtpark", s: x.on, k: "on", t: `35 ${x.min}` },
    { n: "K", c: "#c9b8e8", name: "Kerstin", obj: "Praxis Dr. Sommer", s: x.on, k: "on", t: `1:12` },
    { n: "P", c: "#cecbc2", name: "Petra", obj: "Büro am Stadtpark", s: x.pause, k: "pause", t: `10 ${x.min}` },
    { n: "L", c: "#d8d4cc", name: "Lena", obj: "Praxis Dr. Sommer", s: x.soon, k: "soon", t: `${x.from} 14:00` },
  ];
  return (
    <>
      <div className="ak-head"><h4>{x.team}</h4><span className="ak-pill">{x.map}</span><span className="ak-pill is-live"><i />2 {x.live}</span></div>
      <div className="ak-card">
        {rows.map((r) => (
          <div key={r.name} className="ak-row">
            <Av n={r.n} c={r.c} />
            <div className="ak-rt"><b>{r.name}</b><span>{r.obj}</span></div>
            <div className="ak-rs"><em className={`is-${r.k}`}><i />{r.s}</em><span>{r.t}</span></div>
          </div>
        ))}
      </div>
    </>
  );
}

function Material({ x }: { x: Record<string, string> }) {
  const it = [
    { n: x.glass, p: 82 }, { n: x.san, p: 28, low: true }, { n: x.bags, p: 64 }, { n: x.cloths, p: 18, low: true },
  ];
  return (
    <>
      <div className="ak-head"><h4>{x.material}</h4><span className="ak-pill">Büro am Stadtpark</span></div>
      <div className="ak-card">
        {it.map((r) => (
          <div key={r.n} className="ak-mat">
            <div className="ak-mt"><b>{r.n}</b>{r.low && <em className="is-low">{x.low}</em>}</div>
            <div className="ak-bar"><span className={r.low ? "is-low" : ""} style={{ width: `${r.p}%` }} /></div>
          </div>
        ))}
      </div>
      <div className="ak-foot"><span className="ak-btn">{x.reorder}</span></div>
    </>
  );
}

function Zettel({ x }: { x: Record<string, string> }) {
  const rows = [
    { d: x.mo, o: "Büro am Stadtpark", z: "07:00 – 11:30", s: "4:30" },
    { d: x.tu, o: "Praxis Dr. Sommer", z: "07:00 – 11:00", s: "4:00" },
    { d: x.we, o: "Büro am Stadtpark", z: "14:00 – 18:15", s: "4:15" },
  ];
  return (
    <>
      <div className="ak-head"><h4>{x.sheet}</h4><span className="ak-pill is-live"><i />{x.auto}</span></div>
      <div className="ak-card">
        {rows.map((r) => (
          <div key={r.d} className="ak-zrow">
            <span className="ak-d">{r.d}</span>
            <div className="ak-rt"><b>{r.o}</b><span>{r.z}</span></div>
            <strong>{r.s}</strong>
          </div>
        ))}
        <div className="ak-zsum"><span>{x.sum}</span><strong>12:45</strong></div>
      </div>
    </>
  );
}

function Schicht({ x }: { x: Record<string, string> }) {
  return (
    <>
      <div className="ak-head"><h4>{x.today}</h4></div>
      <div className="ak-card ak-self">
        <div><b>{x.self}</b><span>{x.selfp}</span></div>
        <span className="ak-btn">{x.start}</span>
      </div>
      <p className="ak-sub">{x.tasks}</p>
      <div className="ak-card">
        {[x.t1, x.t2, x.t3].map((t, i) => (
          <div key={t} className="ak-task">
            <span className={`ak-chk${i === 0 ? " is-on" : ""}`}>{i === 0 && <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>}</span>
            <b>{t}</b>
          </div>
        ))}
      </div>
    </>
  );
}

function Aufgaben({ x }: { x: Record<string, string> }) {
  const t = [x.t1, x.t2, x.t3, x.t4];
  return (
    <>
      <div className="ak-head"><h4>{x.tasks}</h4><span className="ak-pill is-live">2/4</span></div>
      <div className="ak-card ak-prog"><span>{x.prog}</span><div className="ak-bar"><span style={{ width: "50%" }} /></div></div>
      <div className="ak-card" style={{ marginTop: 14 }}>
        {t.map((tx, i) => (
          <div key={tx} className="ak-task">
            <span className={`ak-chk${i < 2 ? " is-on" : ""}`}>{i < 2 && <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>}</span>
            <b className={i < 2 ? "is-done" : ""}>{tx}</b>
          </div>
        ))}
      </div>
    </>
  );
}

function Melden({ x }: { x: Record<string, string> }) {
  const it = [{ n: x.soap, on: true }, { n: x.bags }, { n: x.glass }, { n: x.cloths }];
  return (
    <>
      <div className="ak-head"><h4>{x.rep}</h4></div>
      <div className="ak-chips">
        {it.map((r) => <span key={r.n} className={`ak-chip${r.on ? " is-on" : ""}`}>{r.n}</span>)}
      </div>
      <div className="ak-foot" style={{ justifyContent: "flex-start", marginTop: 22 }}><span className="ak-btn">{x.sendb}</span></div>
      <div className="ak-card ak-sentc"><i /><div><b>{x.soap}</b><span>{x.sent} · Büro am Stadtpark</span></div></div>
    </>
  );
}

const SZENEN: Record<string, (p: { x: Record<string, string> }) => React.JSX.Element> = { live: Live, material: Material, zettel: Zettel, schicht: Schicht, aufgaben: Aufgaben, melden: Melden };

export default function AppSzene({ id, tall = false }: { id: string; tall?: boolean }) {
  const { lang } = useT();
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.9);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const x = TX[(lang as Lang) in TX ? (lang as Lang) : "de"];
  return (
    <div ref={box} className={`ak${tall ? " is-tall" : ""}`} style={{ aspectRatio: `${W} / ${tall ? 860 : H}` }}>
      <div className="ak-in" style={{ width: W, height: tall ? 860 : H, transform: `scale(${scale})` }}>
        <div className="ak-bar0"><b>Stundello</b><span>{x.ex}</span></div>
        {tall && <div className="ak-tabs" aria-hidden><i className="is-on" /><i /><i /><i /></div>}
        {Object.keys(SZENEN).map((k) => {
          const S = SZENEN[k];
          return <div key={k} className={`ak-s${k === id ? " is-on" : ""}`}><S x={x} /></div>;
        })}
      </div>
    </div>
  );
}
