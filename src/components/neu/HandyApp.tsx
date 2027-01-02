"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { SFlach } from "@/components/Logo";
import { gesicht } from "./Gesichter";
import { ANSICHTEN, ZEICHEN, type Ansicht, type AppTexte } from "./NeuApp";
import a from "./handyapp.module.css";

/**
 * Die App auf dem Handy, als echte Flächen statt als Standbild (Stefan, 02.01.2027: „die Screens gefüllt und animiert, überall"). Jede Ansicht ist voll belegt und spielt einmal eine kleine Szene von rund 4 Sekunden,
 * danach laufen nur Uhr, Welle und Punkt weiter. Bewegt wird alles in CSS (handyapp.module.css), gestartet durch `an`; ohne Bewegung steht gleich das fertige Bild.
 * Alle Maße in em, die Schriftgröße hängt an der Breite des Geräts. Steht in Einblick.tsx: am Handy im Rahmen, am Rechner zu dritt im Reiter „Handy".
 */
const ORT = { praxis: "Praxis Dr. Sommer", buero: "Büro am Stadtpark", kita: "Kita Sonnenhof" } as const;
type Ort = keyof typeof ORT;
const BILD: Record<Ort, string> = { praxis: "/media/neu/app/raum-empfang.webp?v=2", buero: "/media/neu/app/raum-buero.webp?v=1", kita: "/media/neu/app/raum-kita.webp?v=1" };
const LEUTE = ["Marco", "Kerstin", "Petra", "Lena"];
/** Der Tag von 6 bis 16 Uhr: Person, von, bis, Objekt. Der letzte Eintrag ist zuerst offen, dann übernimmt ihn Lena. */
const TAG: [number, number, number, Ort][] = [[0, 6, 8, "praxis"], [1, 7, 10, "kita"], [2, 6, 9, "buero"], [0, 9, 12, "buero"], [2, 10, 12, "praxis"], [3, 9, 11, "kita"], [1, 11, 13, "praxis"], [0, 13, 15, "kita"], [2, 13, 15, "kita"], [3, 12, 15, "buero"], [1, 14, 16, "buero"], [3, 6, 8, "praxis"]];
/** Team: Person, Objekt, Strecken des Tages in Prozent, Stand. */
const TEAM: [string, Ort, [number, number][], "live" | "pause" | "fertig" | "geplant"][] = [["Marco", "buero", [[0, 20], [25, 62]], "live"], ["Lena", "praxis", [[6, 70]], "live"], ["Kerstin", "kita", [[10, 40], [46, 58]], "pause"], ["Petra", "praxis", [[5, 30], [35, 55]], "fertig"], ["Anna", "buero", [[72, 96]], "geplant"]];
const WOCHE = [31, 34.5, 33, 36, 28.5, 12, 0];
const uhr = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const v = (o: Record<string, string | number>) => o as CSSProperties;

const Z = ({ d }: { d: string }) => <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const Haken = () => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5 6.7 11.5 12.5 5" /></svg>;
const Welle = () => <span className={a.welle}><i /><i /><i /><i /></span>;
const Kopf = ({ n, live }: { n: string; live?: boolean }) => <span className={a.kopf} data-live={live || undefined}><i style={gesicht(n)} /></span>;
/* eslint-disable-next-line @next/next/no-img-element */
const Foto = ({ o }: { o: Ort }) => <img src={BILD[o]} alt="" loading="lazy" decoding="async" draggable={false} />;

export default function HandyApp({ t, ansicht, an }: { t: AppTexte; ansicht: Ansicht; an: boolean }) {
  const [s, setS] = useState(0);
  useEffect(() => { if (!an) return; const i = window.setInterval(() => setS((x) => x + 1), 1000); return () => window.clearInterval(i); }, [an]);
  const stand = (k: "live" | "pause" | "fertig" | "geplant") => <em className={a.marke} data-k={k}>{k === "live" ? t.einsatz : t[k]}</em>;
  const kurz = (o: Ort) => t[o];
  return (
    <div className={a.app} data-an={an || undefined} aria-hidden>
      <div className={a.blatt}>
        {ansicht === "heute" && <>
          <header><Kopf n="Petra" /><h4>{t.gruss}<small className={a.wechsel}><span>{t.live.replace("{n}", "2")}</span><span>{t.live.replace("{n}", "3")}</span></small></h4></header>
          <section className={a.live}><Foto o="buero" /><em><i />Live</em><p><Kopf n="Marco" /><span><b>Marco</b><small>{ORT.buero}</small></span><time><Welle />{uhr(8229 + s)}</time></p></section>
          <section className={a.karte}>
            <h5>{t.teamheute}</h5>
            {(["Lena", "Kerstin", "Petra"] as const).map((n, i) => <div className={a.mensch} key={n} style={v({ "--i": i })} data-neu={i === 1 || undefined}>
              <Kopf n={n} live={i < 2} /><span><b>{n}</b><small>{ORT[(["praxis", "kita", "praxis"] as const)[i]]}</small></span>
              {i === 1 ? <span className={a.zwei}>{stand("geplant")}{stand("live")}</span> : stand(i ? "fertig" : "live")}
              <u style={v({ "--w": [0.72, 0.16, 1][i] })} />
            </div>)}
          </section>
          <section className={a.karte}><h5>{t.aufgaben}</h5>{[t.a1, t.a2, t.a3].map((x, i) => <p className={a.haken} key={x} style={v({ "--i": i })}><i><Haken /></i>{x}<Kopf n="Lena" /></p>)}</section>
          <div className={a.ruf}><SFlach /><span><b>{t.gestartet}</b><small>Kerstin · {ORT.kita}</small></span><time>08:00</time></div>
        </>}

        {ansicht === "plan" && <>
          <header><h4>{t.plan}</h4><span className={a.stand}><b className={a.wechsel}><span>{t.offen} 1</span><span><Haken />{t.erledigt}</span></b></span></header>
          <div className={a.koepfe}>{LEUTE.map((n) => <span key={n}><Kopf n={n} /><small>{n}</small></span>)}</div>
          <div className={a.raster}>
            {[6, 8, 10, 12, 14, 16].map((h) => <time key={h} style={v({ "--v": h - 6 })}>{String(h).padStart(2, "0")}</time>)}
            {TAG.map(([p, von, bis, o], i) => <span key={i} className={a.dienst} data-o={o} data-offen={i === TAG.length - 1 || undefined} style={v({ "--p": p, "--v": von - 6, "--d": bis - von, "--i": i })}><b>{kurz(o)}</b><small>{von}–{bis}</small>{i === TAG.length - 1 && <i><Haken /></i>}</span>)}
            <i className={a.nun} />
          </div>
          <div className={a.ruf} data-unten><Kopf n="Lena" /><span><b>{w(t.lena)} {t.zeit}</b><small>{ORT.praxis}</small></span><i><Haken /></i></div>
        </>}

        {ansicht === "team" && <>
          <header><h4>{t.team}<small>{t.live.replace("4", "5").replace("{n}", "2")}</small></h4></header>
          <section className={a.karte}>{TEAM.map(([n, o, strecken, k], i) => <div className={a.zeile} key={n} style={v({ "--i": i })}>
            <Kopf n={n} live={k === "live"} /><span><b>{n}</b><small>{ORT[o]}</small></span>{stand(k)}
            <p>{strecken.map(([x, y], j) => <u key={j} data-k={j === strecken.length - 1 ? k : "fertig"} style={v({ left: `${x}%`, width: `${y - x}%`, "--j": j })} />)}</p>
          </div>)}</section>
          <section className={a.karte}><h5>{t.zeiten}<b>{WOCHE.reduce((x, y) => x + y, 0)} h</b></h5><div className={a.saeulen}>{WOCHE.map((h, i) => <i key={i} style={v({ "--h": Math.max(0.04, h / 36), "--i": i })} data-heute={i === 4 || undefined} />)}</div></section>
        </>}

        {ansicht === "objekte" && <>
          <header><h4>{t.objekte}<small>3</small></h4></header>
          {(["buero", "praxis", "kita"] as const).map((o, i) => <section className={a.objekt} key={o} style={v({ "--i": i })}>
            <Foto o={o} /><em className={a.ring} style={v({ "--z": [1, 0.66, 0.33][i] })}><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" /><circle cx="18" cy="18" r="15" pathLength={1} /></svg><b>{[3, 2, 1][i]}/3</b></em>
            <p><span><b>{ORT[o]}</b><small>{[t.fertig, t.laeuft, t.laeuft][i]}</small></span>{[["Marco"], ["Lena", "Petra"], ["Kerstin"]][i].map((n) => <Kopf key={n} n={n} live={i > 0} />)}</p>
          </section>)}
          <section className={a.karten}>{([["buero", 64, 52], ["praxis", 30, 38], ["kita", 46, 76]] as [Ort, number, number][]).map(([o, x, y], i) => <span key={o} style={v({ left: `${x}%`, top: `${y}%`, "--i": i })}><Foto o={o} /></span>)}</section>
        </>}
      </div>
      <nav className={a.leiste}>{ANSICHTEN.map((k) => <i key={k} data-da={k === ansicht || undefined}><Z d={ZEICHEN[k]} /></i>)}</nav>
    </div>
  );
}
/** Der Name aus dem Spot endet mit einem Punkt, hier folgt die Uhrzeit. */
const w = (x: string) => x.replace(/\.$/, ",");
