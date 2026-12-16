"use client";

import ObjectIcon from "./ObjectIcon";
import { useT } from "@/lib/i18n/client";

/**
 * Nur die Bausteine der App, um die es im Satz daneben geht (Stefan, 16.12.2026, 15:06 Uhr):
 * kein ganzer Bildschirm, Flächen immer weiß, hellgrau oder dunkel, nie rot oder bunt.
 * Reihenfolge wie im Text. Namen und Orte sind Beispiele.
 */
const W = {
  de: { live: "Gerade im Einsatz", since: "seit", pause: "Pause", miss: "Das fehlt", order: "Als bestellt markieren", sheet: "Stundenzettel", week: "Diese Woche", days: ["Mo", "Di", "Mi", "Do", "Fr"], start: "Schicht starten", clock: "Uhr", tasks: "Aufgaben", t: ["Schreibtische wischen", "Teeküche reinigen", "Böden saugen"], what: "Was fehlt?", m: ["Müllbeutel", "Seife", "Handschuhe", "Glasreiniger"], send: "Absenden", o1: "Praxis am Markt", o2: "Büro am Stadtpark", o3: "Kita Sonnenhof" },
  en: { live: "Working right now", since: "since", pause: "Break", miss: "Missing", order: "Mark as ordered", sheet: "Timesheet", week: "This week", days: ["Mo", "Tu", "We", "Th", "Fr"], start: "Start shift", clock: "", tasks: "Tasks", t: ["Wipe desks", "Clean the kitchenette", "Vacuum floors"], what: "What is missing?", m: ["Bin bags", "Soap", "Gloves", "Glass cleaner"], send: "Send", o1: "Market Practice", o2: "Park Office", o3: "Sunny Nursery" },
  pl: { live: "Teraz w pracy", since: "od", pause: "Przerwa", miss: "Brakuje", order: "Oznacz jako zamówione", sheet: "Karta godzin", week: "Ten tydzień", days: ["Pn", "Wt", "Śr", "Cz", "Pt"], start: "Rozpocznij zmianę", clock: "", tasks: "Zadania", t: ["Przetrzeć biurka", "Posprzątać kuchnię", "Odkurzyć podłogi"], what: "Czego brakuje?", m: ["Worki", "Mydło", "Rękawice", "Płyn do szyb"], send: "Wyślij", o1: "Przychodnia Rynek", o2: "Biuro przy parku", o3: "Przedszkole Słońce" },
  ru: { live: "Сейчас на объекте", since: "с", pause: "Пауза", miss: "Не хватает", order: "Отметить как заказано", sheet: "Табель", week: "Эта неделя", days: ["Пн", "Вт", "Ср", "Чт", "Пт"], start: "Начать смену", clock: "", tasks: "Задачи", t: ["Протереть столы", "Убрать кухню", "Пропылесосить полы"], what: "Чего не хватает?", m: ["Мешки", "Мыло", "Перчатки", "Для стёкол"], send: "Отправить", o1: "Клиника на рынке", o2: "Офис у парка", o3: "Детсад Солнышко" },
} as const;

const Tick = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5 10 17.5 19 7.5" /></svg>;
const Face = ({ n }: { n: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img className="bux-face" src={`/kugel/p${n}.webp`} alt="" width={46} height={46} loading="lazy" draggable={false} />
);

export default function BuehneUi({ k }: { k: "admin" | "worker" }) {
  const { lang } = useT();
  const w = W[lang as keyof typeof W] || W.de;
  if (k === "admin")
    return (
      <div className="bux">
        <div className="bux-c">
          <h4>{w.live}</h4>
          {([["20", "Anna", w.o1, "2:14", false], ["13", "Lena", w.o2, "0:48", false], ["14", "Marco", w.o3, w.pause, true]] as const).map(([n, name, at, t, p]) => (
            <div key={name} className="bux-p"><span className={p ? "" : "bux-on"}><Face n={n} /></span><span><b>{name}</b><small>{at}</small></span><em className={p ? "is-soft" : ""}>{t}</em></div>
          ))}
        </div>
        <div className="bux-c is-dark">
          <h4>{w.miss}</h4>
          <p className="bux-l"><b>3</b>{w.m[0]}</p>
          <p className="bux-l"><b>2</b>{w.m[1]}</p>
          <span className="bux-btn">{w.order}</span>
        </div>
        <div className="bux-c">
          <h4>{w.sheet}<small>{w.week}</small></h4>
          <div className="bux-num">31:40 h</div>
          <div className="bux-bars">{[62, 88, 74, 100, 54].map((h, i) => <span key={i}><i style={{ height: h * 0.72, transitionDelay: `${0.35 + i * 0.07}s` }} /><small>{w.days[i]}</small></span>)}</div>
        </div>
      </div>
    );
  return (
    <div className="bux">
      <div className="bux-c is-dark">
        <div className="bux-o"><ObjectIcon name={w.o2} size={52} mark /><span><b>{w.o2}</b><small>18:00–20:00 {w.clock}</small></span></div>
        <span className="bux-btn"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.8v14.4a1.2 1.2 0 0 0 1.8 1l11.6-7.2a1.2 1.2 0 0 0 0-2L8.800 3.800a1.2 1.2 0 0 0-1.800 1z" /></svg>{w.start}</span>
      </div>
      <div className="bux-c">
        <h4>{w.tasks}<small>2/3</small></h4>
        {w.t.map((x, i) => <p key={x} className={`bux-t ${i < 2 ? "is-done" : ""}`} style={{ transitionDelay: `${0.5 + i * 0.25}s` }}><i>{i < 2 && <Tick />}</i>{x}</p>)}
      </div>
      <div className="bux-c">
        <h4>{w.what}</h4>
        <div className="bux-chips">{w.m.map((x, i) => <span key={x} className={i === 0 ? "is-on" : ""}>{x}</span>)}</div>
        <span className="bux-btn">{w.send}</span>
      </div>
    </div>
  );
}
