import type { CSSProperties } from "react";
import Iphone from "@/components/site/Iphone";
import Gesichter from "./Gesichter";
import s from "./schritte.module.css";

/** Die drei Schritte des Ablaufs, groß untereinander wie auf der alten Seite (Stefan, 31.12.2026: „mehr wie die jetzige Seite, aber neuer Stil"): Zahl, Überschrift, Satz, daneben Telefon oder Stundenzettel. Je Schritt EINE weiße Fläche, das Gerät wird unten angeschnitten. */
const TAGE: [string, string, string][] = [["Mo", "06:02 – 10:04", "4:02"], ["Di", "06:00 – 09:58", "3:58"], ["Mi", "06:01 – 10:02", "4:01"], ["Do", "06:00 – 10:01", "4:01"]];
export default function Schritte({ schritte }: { schritte: { nr: string; title: string; text: string }[] }) {
  return (
    <div className={s.schritte}>
      {schritte.map((x, i) => (
        <article key={x.nr}>
          <div className={s.text}><div><h2>{x.title}.</h2><p>{x.text}</p></div><b aria-hidden>{x.nr}</b></div>
          <div className={s.bild} aria-hidden>
            {i === 0 && <><span className={s.handy}><Iphone src="/media/neu/app/handy-schicht.webp?v=6" /></span><span className={s.chip}><i><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M2.8 6.3l2.2 2.2 4.3-4.7" /></svg></i>Standort bestätigt</span></>}
            {i === 1 && <><span className={s.handy}><Iphone src="/media/neu/app/handy-aufgaben.webp?v=6" /></span><span className={s.chip}><u style={{ backgroundImage: "url(/photos/neu/sanitaer-detail-1.webp)" }} />Foto dazu</span></>}
            {i === 2 && <div className={s.zettel}><header><Gesichter wer={["Lena"]} size={40} /><span><b>Stundenzettel</b>Lena Beispiel</span><em>PDF</em></header>{TAGE.map(([d, z, h], k) => <p key={d} style={{ "--i": k } as CSSProperties}><span>{d}</span><span>{z}</span><b>{h}</b></p>)}<footer><span>Summe</span><b>16:02</b></footer></div>}
          </div>
        </article>
      ))}
    </div>
  );
}
