"use client";

import { useState, type CSSProperties } from "react";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import SiteIcon from "@/components/site/SiteIcon";
import { Haken } from "./Szenen";
import g from "./seite.module.css";
import s from "./kikann.module.css";

/** Was die eigene KI in Stundello tut (Stefan, 02.01.2027: „mehr Aufwand, gesamte Seite"): je Karte der Satz, den man sagt, und was daraus wird. Lesen und Schreiben lassen sich einzeln zeigen. */
export type Werkzeug = { art: "lesen" | "schreiben"; h: string; p: string; satz: string; name: string };
const ARTEN = [["alle", "Alles"], ["lesen", "Lesen"], ["schreiben", "Schreiben"]] as const;
export default function KiKann({ werkzeuge }: { werkzeuge: Werkzeug[] }) {
  const [art, setArt] = useState<(typeof ARTEN)[number][0]>("alle");
  return (
    <>
      <div className={s.filter} role="group" aria-label="Werkzeuge filtern">{ARTEN.map(([a, w]) => <button key={a} type="button" aria-pressed={art === a} onClick={() => setArt(a)}>{w}</button>)}</div>
      <div className={s.karten}>
        {werkzeuge.map((x) => <article key={x.name} data-aus={(art !== "alle" && art !== x.art) || undefined}><q><span>{x.satz}</span></q><div><h3>{x.h}</h3><p>{x.p}</p></div><code>{x.name}</code></article>)}
      </div>
    </>
  );
}

/** Die Regeln: der eigene Schlüssel bleibt verdeckt, jede Verbindung lässt sich mit einem Klick trennen. Der Schalter ist echt zum Ausprobieren. */
const VERBUNDEN: [BrandId, string, string][] = [["claude", "Claude", "#d97757"], ["openai", "ChatGPT", "#141414"]];
export function KiRegeln() {
  const [an, setAn] = useState([true, true]);
  return (
    <div className={s.regeln}>
      <article className={g.karte}>
        <div><h3>Deine KI darf, was du darfst</h3><p>Nicht mehr. Ein Klick in den Einstellungen trennt die Verbindung.</p></div>
        <div className={s.zeilen}>
          {VERBUNDEN.map(([id, n, ton], i) => <div key={id} data-an={an[i] || undefined}><i style={{ color: ton }}><BrandLogo id={id} size={22} /></i><span><b>{n}</b><small>{an[i] ? "Verbunden, mit deinen Rechten" : "Getrennt"}</small></span><button type="button" role="switch" aria-checked={an[i]} aria-label={`${n} verbunden (Beispiel)`} onClick={() => setAn((v) => v.map((w, j) => (j === i ? !w : w)))}><u /></button></div>)}
        </div>
      </article>
      <article className={g.karte}>
        <div><h3>Jede Aktion steht im Protokoll</h3><p>Du siehst, was deine KI eingetragen hat. Auf Wunsch gilt es erst nach deiner Freigabe.</p></div>
        <div className={s.zeilen} aria-hidden>
          {[["kalender", "Einsatz angelegt", "Claude, 09:41"], ["aufgaben", "Aufgabe angelegt", "ChatGPT, 09:52"]].map(([z, h, p], i) => <div key={h} style={{ "--i": i } as CSSProperties}><SiteIcon name={z} size={46} flach className={s.zeichen} /><span><b>{h}</b><small>{p}</small></span><em><Haken /></em></div>)}
        </div>
      </article>
      <article className={g.karte}>
        <div><h3>Eigener KI-Schlüssel</h3><p>Hinterlege deinen Anthropic-Schlüssel, dann läuft die KI in der App über dein Konto. Er wird nie im Klartext angezeigt.</p></div>
        <div className={s.zeilen} aria-hidden>
          <div><SiteIcon name="schluessel" size={46} flach className={s.zeichen} /><span><b className={s.geheim}>sk-ant-{Array.from({ length: 9 }, (_, i) => <u key={i} style={{ "--i": i } as CSSProperties} />)}</b><small>Anthropic</small></span><em><Haken /></em></div>
          <div><SiteIcon name="schloss" size={46} flach className={s.zeichen} /><span><b>Nur verdeckt sichtbar</b><small>Jederzeit löschbar</small></span><em><Haken /></em></div>
        </div>
      </article>
    </div>
  );
}
