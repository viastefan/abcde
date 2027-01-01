import SiteIcon from "@/components/site/SiteIcon";
import g from "./seite.module.css";
import s from "./dienste.module.css";

/** Wer Daten verarbeitet, nach Aufgabe geordnet (Stefan, 01.01.2027: die lange Liste großer Namen war „richtig Scheiße"). Vier Karten, je Dienst eine Zeile mit Zeichen; ein Tipp klappt Zweck und Sitz auf (weich durch Falten.tsx). Der Text steht immer im Dokument. */
export type Dienst = { zeichen: string; name: string; aufgabe: string; text: string; sitz?: string };
export type Gruppe = { h: string; p: string; dienste: Dienst[] };
export default function Dienste({ gruppen }: { gruppen: Gruppe[] }) {
  return (
    <div className={s.dienste}>
      {gruppen.map((x) => (
        <article key={x.h} className={g.karte}>
          <div><h3>{x.h}</h3><p>{x.p}</p></div>
          <div className={s.zeilen}>
            {x.dienste.map((d) => (
              <details key={d.name}>
                <summary><SiteIcon name={d.zeichen} size={42} flach className={s.zeichen} /><span><b>{d.name}</b><small>{d.aufgabe}</small></span><i aria-hidden /></summary>
                <div><p>{d.text}</p>{d.sitz && <p className={s.sitz}><span>Sitz</span>{d.sitz}</p>}</div>
              </details>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}
