"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { gesicht } from "./Gesichter";
import { SFlach } from "@/components/Logo";
import a from "./app.module.css";

/**
 * Die App im Fenster der neuen Startseite (Einblick.tsx; Stefan, 30.12.2026): kein Video und kein Bild, sondern echte Flächen, gestochen scharf und zum Anklicken.
 * Seit dem 31.12.2026, nachts, groß wie in Stefans Vorlage: links Schicht und Nello, rechts die Zeitleiste mit gefüllten Blöcken, darunter Aufgaben und das Live-Bild vom Einsatz. Jede Ansicht füllt das Fenster.
 * Solange niemand hineingreift, führt ein Zeiger vor, wie die App bedient wird. Wer die Maus hineinbewegt oder tippt, übernimmt.
 * Alle Maße in em: die Schriftgröße hängt an der Fensterbreite (app.module.css), so bleibt alles im Verhältnis.
 */
export type AppTexte = Record<string, string>;
export type Ansicht = "heute" | "plan" | "team" | "objekte";
export const ANSICHTEN: Ansicht[] = ["heute", "plan", "team", "objekte"];
type Schicht = "bereit" | "frage" | "laeuft" | "pause" | "fertig";
type Art = "live" | "fertig" | "geplant";
const LEUTE = ["Marco Beispiel", "Kerstin Beispiel", "Petra Beispiel", "Lena Beispiel"] as const, ICH = 2;
const ORTE = [["Praxis Dr. Sommer", "praxis"], ["Büro am Stadtpark", "buero"], ["Kita Sonnenhof", "kita"]] as const;
/** Wochenplan: je Person die Tage (0 = Montag), Zeit und Objekt. */
const PLAN: [number[], string, number][] = [[[0, 1, 2, 3, 4], "11–15", 1], [[0, 2, 4], "07–10", 2], [[0, 1, 3], "13–14", 0], [[0, 1, 2, 3], "15–17", 2]];
/** Noch offen: Person, die passt, und Tag. Zeit und Objekt stehen im Plan der Person. */
const OFFEN = [[3, 4], [2, 4], [1, 3]] as const;
/** Zeitleiste von heute, 6 bis 18 Uhr: von, bis, Objekt. Der zweite Eintrag ist der aktuelle, seine Art hängt vom Stand ab. Jetzt ist 13:38. */
const TAG: [number, number, number][][] = [[[6, 8, 0], [11.35, 13.63, 1]], [[6.93, 10.43, 2]], [[8.5, 10.5, 0], [13, 14, 0]], [[6.5, 9, 1], [13, 15, 0]]];
const SPANNE = [[11.35, 13.63], [6.93, 10.43], [13, 14], [13, 15]], WO = [1, 2, 0, 0], DAUER = ["4 h 17 min", "3 h 30 min", "2 h 00 min", "2 h 30 min"];
/** Arbeitsstunden im Dezember 2026 bis heute (28.), Beispielwerte: Wochenende und Feiertage sind leer. */
const MONAT = Array.from({ length: 31 }, (_, i) => { const w = (i + 1) % 7; return i > 27 ? -1 : w >= 4 && w < 6 || i === 24 || i === 25 ? 0 : i === 27 ? 12 : [16, 19, 21, 17, 0, 0, 14][w] + ((i * 5) % 4); });
const ort = (h: number) => ((h - 6) / 12) * 100;
const uhr = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

const Z = ({ d }: { d: string }) => <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const HAKEN = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3.5 8.5 6.7 11.5 12.5 5" /></svg>;
const WELLE = <span className={a.welle} aria-hidden><i /><i /><i /><i /></span>;
export const ZEICHEN: Record<Ansicht, string> = {
  heute: "M3.5 9 10 3.5 16.5 9v7a.5.5 0 0 1-.5.5h-3.5v-4.5h-5v4.5H4a.5.5 0 0 1-.5-.5z",
  plan: "M4 5h12a.5.5 0 0 1 .5.5V16a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V5.5A.5.5 0 0 1 4 5zM3.5 8.5h13M7 3.5v3M13 3.5v3",
  team: "M7.5 9.5a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5zM2.5 16.5c.3-2.6 2.3-4.2 5-4.2s4.7 1.6 5 4.2M13 4.3a2.6 2.6 0 0 1 0 5M14.6 12.6c1.6.5 2.6 1.9 2.9 3.9",
  objekte: "M4 16.5V4a.5.5 0 0 1 .5-.5h6a.5.5 0 0 1 .5.5v12.5M11 8.5h4.5a.5.5 0 0 1 .5.5v7.5M2.5 16.5h15M6.5 7h2M6.5 10h2M6.5 13h2M13.2 11.5h.6M13.2 14h.6",
};

/** `an`: das Fenster steht im Bild. `griff`: zählt hoch, wenn jemand einen Reiter wählt; ab dann bleibt die Vorführung in dieser Ansicht. */
export default function NeuApp({ t, locale, ansicht, setAnsicht, an, griff }: { t: AppTexte; locale: string; ansicht: Ansicht; setAnsicht: (a: Ansicht) => void; an: boolean; griff: number }) {
  const ref = useRef<HTMLDivElement>(null), zeiger = useRef<HTMLSpanElement>(null);
  const [schicht, setSchicht] = useState<Schicht>("bereit");
  const [sek, setSek] = useState(0);
  const [live, setLive] = useState(0);
  const [erledigt, setErledigt] = useState<number[]>([]);
  const [neu, setNeu] = useState<string[]>([]);
  const [einsatz, setEinsatz] = useState(false);
  const [art, setArt] = useState(-1);
  const [nello, setNello] = useState<0 | 1 | 2 | 3 | 4>(0); // leer, tippt, schaut in den Plan, schlägt vor, erledigt
  const [getippt, setGetippt] = useState(0);
  const [hand, setHand] = useState(false);
  const stand = useRef(ansicht), selbst = useRef(false);
  stand.current = ansicht;
  const frisch = useRef(() => {});
  frisch.current = () => { setSchicht("bereit"); setSek(0); setErledigt([]); setNeu([]); setEinsatz(false); setArt(-1); setNello(0); setGetippt(0); };

  useEffect(() => {
    if (!an) return;
    const i = window.setInterval(() => { setLive((x) => x + 1); if (schicht === "laeuft") setSek((x) => x + 1); }, 1000);
    return () => window.clearInterval(i);
  }, [an, schicht]);
  // Nello: die Frage schreibt sich, er schaut in den Plan und schlägt vor. Eingeteilt wird erst nach dem Klick.
  useEffect(() => {
    if (nello === 1) {
      if (getippt >= t.nfrage.length) { const w = window.setTimeout(() => setNello(2), 420); return () => window.clearTimeout(w); }
      const w = window.setTimeout(() => setGetippt((x) => x + 1), 30); return () => window.clearTimeout(w);
    }
    if (nello === 2) { const w = window.setTimeout(() => setNello(3), 1300); return () => window.clearTimeout(w); }
  }, [nello, getippt, t.nfrage]);

  // Wer hineingreift, übernimmt; nach einer Weile Ruhe geht es in derselben Ansicht weiter.
  useEffect(() => {
    const el = ref.current!; let wieder = 0;
    const spaeter = (ms: number) => { window.clearTimeout(wieder); wieder = window.setTimeout(() => setHand(false), ms); };
    const rein = (e: PointerEvent) => { if (!e.isTrusted) return; window.clearTimeout(wieder); setHand(true); if (e.type === "pointerdown") selbst.current = true; if (e.pointerType !== "mouse") spaeter(12000); };
    const raus = (e: PointerEvent) => { if (e.pointerType === "mouse") spaeter(6000); };
    el.addEventListener("pointermove", rein); el.addEventListener("pointerdown", rein); el.addEventListener("pointerleave", raus);
    return () => { window.clearTimeout(wieder); el.removeEventListener("pointermove", rein); el.removeEventListener("pointerdown", rein); el.removeEventListener("pointerleave", raus); };
  }, []);

  // Vorführung: läuft nur, wenn das Fenster im Bild ist und niemand hineingreift.
  useEffect(() => {
    if (!an || hand || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current!, z = zeiger.current!; let lebt = true;
    const warte = (ms: number) => new Promise<void>((ja, nein) => window.setTimeout(() => (lebt ? ja() : nein()), ms));
    const zu = async (ziel: string, danach = 900) => {
      const d = el.querySelector<HTMLElement>(`[data-ziel="${ziel}"]`);
      if (!d) return;
      const r = d.getBoundingClientRect(), f = el.getBoundingClientRect();
      z.style.left = `${((r.left + r.width * 0.5 - f.left) / f.width) * 100}%`; z.style.top = `${((r.top + r.height * 0.55 - f.top) / f.height) * 100}%`;
      await warte(820);
      z.dataset.klick = ""; await warte(140); d.click(); await warte(220); delete z.dataset.klick;
      await warte(danach);
    };
    const ABLAUF: Record<Ansicht, () => Promise<void>> = {
      heute: async () => { await zu("start", 700); await zu("ja", 1900); await zu("a0", 450); await zu("a1", 900); await zu("nello", 2200 + t.nfrage.length * 34); await zu("einteilen", 2300); },
      plan: async () => { await zu("zelle", 1100); await zu("o0", 900); await zu("o1", 2200); },
      team: async () => { await zu("einsatz", 1900); await zu("alle", 1600); },
      objekte: async () => { await zu("o-1", 1700); await zu("o-2", 1700); await zu("o-a", 1500); },
    };
    const spiel = async () => {
      const nur = griff > 0 || selbst.current;
      for (;;) {
        frisch.current(); z.dataset.an = ""; await warte(1300);
        if (nur) { await ABLAUF[stand.current](); await warte(2600); continue; }
        const los = ANSICHTEN.indexOf(stand.current);
        for (let i = los; i < 4; i++) { if (i > los) await zu(`n-${ANSICHTEN[i]}`, 1200); await ABLAUF[ANSICHTEN[i]](); }
        await zu("n-heute", 500);
      }
    };
    spiel().catch(() => { /* abgelöst */ });
    return () => { lebt = false; delete z.dataset.an; delete z.dataset.klick; };
  }, [an, hand, griff, t.nfrage]);

  const tag = (i: number) => new Date(Date.UTC(2026, 11, 28 + i));
  const kurz = (i: number) => tag(i).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(".", "");
  const datum = tag(0).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" }), monat = tag(0).toLocaleDateString(locale, { month: "long", timeZone: "UTC" });
  const geld = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(196.53);
  const dran = schicht === "laeuft" || schicht === "pause";
  const bild = (k: string) => k === "praxis" ? "/media/neu/app/raum-empfang.webp?v=2" /* echtes Foto, kein Behandlungsstuhl und keine Zeichnung (Stefan, 30.12.2026) */ : `/media/neu/app/raum-${k}.webp?v=1`;
  /* eslint-disable-next-line @next/next/no-img-element */
  const foto = (i: number) => <img src={bild(ORTE[i][1])} alt="" loading="lazy" />;
  const kopf = (nr: number) => <span className={a.kopf} style={gesicht(LEUTE[nr])} aria-hidden />;
  const vor = (nr: number) => LEUTE[nr].split(" ")[0];
  const marke = (k: Art) => <span className={a.marke} data-k={k}>{k === "live" ? <i /> : null}{t[k === "live" ? "einsatz" : k]}</span>;
  const lage: Art[] = ["live", "fertig", schicht === "fertig" ? "fertig" : dran ? "live" : "geplant", "geplant"];
  const zeiten = [`${t.seit} 11:21`, "06:56 – 10:26", "13:00 – 14:00", "13:00 – 15:00"];
  // Team-Einsatz: zwei am selben Ort, deren Zeiten sich überschneiden. Daraus ergibt sich das Kennzeichen von selbst (Stefan, 31.12.2026).
  const partner = (i: number) => LEUTE.findIndex((_, j) => j !== i && WO[j] === WO[i] && SPANNE[j][0] < SPANNE[i][1] && SPANNE[i][0] < SPANNE[j][1]);
  const dazu = (k: string) => setNeu((n) => (n.includes(k) ? n.filter((y) => y !== k) : [...n, k]));
  const knopf = (k: Ansicht, wort: string) => (
    <button type="button" key={k} data-ziel={`n-${k}`} aria-current={ansicht === k ? "page" : undefined} onClick={() => setAnsicht(k)}><Z d={ZEICHEN[k]} />{wort}</button>
  );
  const stumm = (d: string, wort: string) => <span className={a.stumm} aria-hidden><Z d={d} />{wort}</span>;

  return (
    <div ref={ref} className={a.app} data-neu-app-ansicht={ansicht}>
      <aside className={a.seite}>
        <span className={a.ampel} aria-hidden><i /><i /><i /></span>
        <span className={a.firma}><SFlach />Stundello</span>
        <span className={a.suche} aria-hidden><Z d="M9 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM13 13l3.5 3.5" />{t.suche}<kbd>⌘K</kbd></span>
        <nav>
          {knopf("heute", t.heute)}
          {stumm("M10 16.5a1.6 1.6 0 0 0 1.6-1.4H8.4A1.6 1.6 0 0 0 10 16.5zM5 13.5h10c-.9-1-1.4-2-1.4-3.6V8.6a3.6 3.6 0 0 0-7.2 0v1.3c0 1.6-.5 2.6-1.4 3.6z", t.post)}
          {knopf("plan", t.plan)}
          {stumm("M10 16.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM10 6.5V10l2.3 1.5", t.zeiten)}
          <small>{t.bereiche}</small>
          {knopf("objekte", t.objekte)}
          {stumm("M5.5 3.5h9a.5.5 0 0 1 .5.5v12a.5.5 0 0 1-.5.5h-9A.5.5 0 0 1 5 16V4a.5.5 0 0 1 .5-.5zM7.5 7.5h5M7.5 10.5h5M7.5 13.5h3", t.aufgaben)}
          {knopf("team", t.team)}
          {stumm("M6 3.5h5.5L15 7v9a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V4A.5.5 0 0 1 6 3.5zM11.5 3.5V7H15M8 10.5h4.5M8 13.5h4.5", t.buero)}
          {stumm("M3.5 6a.5.5 0 0 1 .5-.5h3.6l1.6 1.8H16a.5.5 0 0 1 .5.5V15a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5z", t.wissen)}
        </nav>
        <span className={a.kiZeile} aria-hidden><Z d="M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-.9.9M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l.9-.9" />{t.ki}</span>
        <span className={a.ich}>{kopf(ICH)}<span><b>Petra Beispiel</b><small>Demo Reinigung GmbH</small></span></span>
      </aside>

      <div className={a.inhalt}>
        {ansicht === "heute" && (
          <div className={a.blatt} key="heute">
            <div className={a.oben}><p className={a.titel}>{t.gruss} <span>{t.gruss2}</span></p>
              <p className={a.chips} aria-hidden>{([[t.rundgang], [t.nachtragen], [t.abwesend, "1"], [t.material]] as [string, string?][]).map(([w, n]) => <span key={w}>{w}{n && <i>{n}</i>}</span>)}</p></div>
            <div className={a.heute}>
              <section className={`${a.karte} ${a.schicht}`}>
                {foto(0)}
                <b>{ORTE[0][0]}</b>
                <p><span className={a.marke} data-k={dran ? "live" : "geplant"}>{dran ? <i /> : null}{dran ? t.laeuft : t.jetzt}</span>{dran ? <time data-steht={schicht === "pause" ? "" : undefined}>{uhr(sek)}</time> : t.uhr}</p>
                {schicht === "bereit" || schicht === "frage" ? (
                  <button type="button" className={a.haupt} data-ziel="start" onClick={() => setSchicht("frage")}><svg viewBox="0 0 12 12" aria-hidden><path d="M3 1.6v8.8L10.4 6z" fill="currentColor" /></svg>{t.start}</button>
                ) : schicht === "fertig" ? (
                  <div className={a.ende}><span>{HAKEN}{t.beendet}<i>{uhr(sek)}</i></span><button type="button" className={a.neben} onClick={() => { setSchicht("bereit"); setSek(0); }}>{t.zurueck}</button></div>
                ) : (
                  <div className={a.laeuft}><button type="button" className={a.neben} onClick={() => setSchicht(schicht === "pause" ? "laeuft" : "pause")}>{schicht === "pause" ? t.weiter : t.pause}</button><button type="button" className={a.haupt} onClick={() => setSchicht("fertig")}>{t.beenden}</button></div>
                )}
              </section>

              <section className={`${a.karte} ${a.nello}`} data-stand={nello}>
                <header><b>{t.frag}</b></header>
                <div className={a.eingabe}>
                  <p data-leer={nello === 0 || undefined}>{nello === 1 ? t.nfrage.slice(0, getippt) : t.nfrage}{nello === 1 && <i />}</p>
                  <button type="button" data-ziel="nello" aria-label={t.frag} onClick={() => { setGetippt(0); setNello(1); }}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 13V3M3.8 7.2 8 3l4.2 4.2" /></svg></button>
                </div>
                <div className={a.antwort}>
                  {nello === 2 && <p className={a.denkt}>{t.nschaut}</p>}
                  {nello > 2 && <p className={a.vorschlag}>{kopf(3)}<span><b>{vor(3)}</b><small>{t.nfrei}</small></span>{nello === 3 ? <button type="button" className={a.haupt} data-ziel="einteilen" onClick={() => setNello(4)}>{t.einteilen}</button> : <em>{HAKEN}{t.erledigt}</em>}</p>}
                </div>
              </section>

              <section className={`${a.karte} ${a.leiste}`}>
                <header><b>{t.teamheute} <span>{datum}</span></b><span className={a.live}><i />{t.live.replace("{n}", dran ? "2" : "1")}</span></header>
                <div className={a.zeit}>
                  <div className={a.stunden} aria-hidden>{[6, 8, 10, 12, 14, 16, 18].map((h) => <span key={h} style={{ left: `${ort(h)}%` }}>{String(h).padStart(2, "0")}</span>)}</div>
                  {LEUTE.map((name, i) => (
                    <div className={a.reihe} key={name}>
                      <span className={a.duo} data-zwei={partner(i) >= 0 || undefined}>{kopf(i)}{partner(i) >= 0 && <i style={gesicht(LEUTE[partner(i)])} aria-hidden />}</span>
                      <span className={a.wer}><b>{name}</b><small>{lage[i] === "fertig" ? t.fertig : ORTE[WO[i]][0]}{partner(i) >= 0 && <em> · {t.mit} {vor(partner(i))}</em>}</small></span>
                      <span className={a.bahn}>{TAG[i].map(([von, bis, o], n) => { const k: Art = n === 1 ? lage[i] : "fertig", weit = bis - von > 1.5; return <span key={n} data-k={k} style={{ left: `${ort(von)}%`, width: `${ort(bis) - ort(von)}%` }}>{weit && <>{k === "live" && WELLE}<b>{t[ORTE[o][1]]}</b></>}</span>; })}</span>
                      <span className={a.dauer}>{i === ICH && (dran || schicht === "fertig") ? uhr(sek) : DAUER[i]}</span>
                    </div>
                  ))}
                  <span className={a.nun} style={{ "--h": ort(13.63) / 100 } as CSSProperties} aria-hidden><i>13:38</i></span>
                </div>
                <footer><span>{t.gearbeitet}<b>12 h 17 min</b></span><span>{t.lohn}<b>{geld}</b></span></footer>
              </section>

              <div className={a.unten}>
                <section className={`${a.karte} ${a.liste}`}>
                  <header><b>{t.aufgaben}</b><span>{erledigt.length} / 3</span></header>
                  {[t.a1, t.a2, t.a3].map((x, i) => (
                    <button type="button" key={x} data-ziel={`a${i}`} role="checkbox" aria-checked={erledigt.includes(i)} onClick={() => setErledigt((e) => (e.includes(i) ? e.filter((y) => y !== i) : [...e, i]))}>
                      <i aria-hidden><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.4 5 8.8 9.6 3.6" /></svg></i>
                      <span>{x}</span>{kopf(ICH)}
                    </button>
                  ))}
                </section>
                <section className={a.schirm}>
                  {foto(1)}
                  <span className={a.live}><i />Live</span>
                  <p>{kopf(0)}<span><b>{vor(0)}</b><small>{ORTE[1][0]}</small></span><time>{WELLE}{uhr(8229 + live)}</time></p>
                </section>
              </div>
            </div>

            {schicht === "frage" && (
              <div className={a.frage} role="dialog" aria-label={t.frage}>
                <div>
                  <b>{t.frage}</b><p>{t.frage2}</p>
                  <span><button type="button" className={a.neben} onClick={() => setSchicht("bereit")}>{t.abbrechen}</button><button type="button" className={a.haupt} data-ziel="ja" onClick={() => { setSek(0); setSchicht("laeuft"); }}>{t.starten}</button></span>
                </div>
              </div>
            )}
          </div>
        )}

        {ansicht === "plan" && (
          <div className={a.blatt} key="plan">
            <div className={a.oben}><p className={a.titel}>{t.plan} <span>{tag(0).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" })} – {tag(6).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" })}</span></p></div>
            <section className={`${a.karte} ${a.woche}`}>
              <div className={a.tage}><span />{[0, 1, 2, 3, 4, 5, 6].map((d) => <span key={d} data-heute={d === 0 ? "" : undefined}>{kurz(d)}<b>{tag(d).getUTCDate()}</b></span>)}</div>
              {LEUTE.map((name, p) => (
                <div className={a.zeile} key={name}>
                  <span className={a.wer}>{kopf(p)}<b>{vor(p)}</b></span>
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                    const k = `${p}-${d}`, fest = PLAN[p][0].includes(d), mehr = neu.includes(k);
                    return fest ? <span key={k} className={a.dienst} data-o={PLAN[p][2]}><b>{PLAN[p][1]}</b><small>{ORTE[PLAN[p][2]][0]}</small></span>
                      : <button type="button" key={k} className={mehr ? `${a.dienst} ${a.frisch}` : a.leer} data-ziel={p === 2 && d === 2 ? "zelle" : undefined} aria-label={`${name}, ${kurz(d)}`} aria-pressed={mehr} onClick={() => dazu(k)}>{mehr ? <><b>{PLAN[p][1]}</b><small>{ORTE[PLAN[p][2]][0]}</small></> : <i aria-hidden>+</i>}</button>;
                  })}
                </div>
              ))}
            </section>
            <section className={`${a.karte} ${a.offen}`}>
              <header><b>{t.offen}</b><span>{OFFEN.filter(([p, d]) => !neu.includes(`${p}-${d}`)).length}</span></header>
              {OFFEN.map(([p, d], i) => { const k = `${p}-${d}`, da = neu.includes(k); return (
                <div key={k} data-da={da || undefined}>{foto(PLAN[p][2])}<span className={a.wer}><b>{ORTE[PLAN[p][2]][0]}</b><small>{kurz(d)} {tag(d).getUTCDate()}., {PLAN[p][1]}</small></span><span className={a.passt}>{kopf(p)}{vor(p)}</span>{da ? <em>{HAKEN}{t.erledigt}</em> : <button type="button" className={a.neben} data-ziel={`o${i}`} onClick={() => dazu(k)}>{t.einteilen}</button>}</div>
              ); })}
            </section>
          </div>
        )}

        {ansicht === "team" && (
          <div className={a.blatt} key="team">
            <div className={a.oben}><p className={a.titel}>{t.team} <span>{LEUTE.length}</span></p>
              <div className={a.wahl} role="group">{[t.alle, t.einsatz].map((x, i) => <button type="button" key={x} data-ziel={i ? "einsatz" : "alle"} aria-pressed={einsatz === Boolean(i)} onClick={() => setEinsatz(Boolean(i))}>{x}</button>)}</div></div>
            <section className={`${a.karte} ${a.leute}`}>
              <div className={a.spalten}><span>{t.person}</span><span>{t.heute}</span><span>{t.gearbeitet}</span><span>{t.status}</span></div>
              {LEUTE.map((name, i) => (
                <div className={a.mensch} key={name} data-blass={(einsatz && lage[i] !== "live") || undefined}><span className={a.wer}>{kopf(i)}<b>{name}</b></span><span>{ORTE[WO[i]][0]}<small>{zeiten[i]}</small></span><span>{DAUER[i]}</span><span>{marke(lage[i])}</span></div>
              ))}
            </section>
            <section className={`${a.karte} ${a.monat}`}>
              <header><b>{t.zeiten} <span>{monat}</span></b><span>{MONAT.reduce((x, y) => x + Math.max(0, y), 0)} h</span></header>
              <div aria-hidden>{MONAT.map((h, i) => <span key={i} data-heute={i === 27 || undefined}><i style={{ height: `${Math.max(3, (Math.max(0, h) / 24) * 100)}%`, "--i": i } as CSSProperties} data-leer={h <= 0 || undefined} /><small>{i + 1}</small></span>)}</div>
            </section>
          </div>
        )}

        {ansicht === "objekte" && (
          <div className={a.blatt} key="objekte">
            <div className={a.oben}><p className={a.titel}>{t.objekte} <span>{ORTE.length}</span></p>
              <div className={a.wahl} role="group">{[t.alle, t.praxis, t.buero, t.kita].map((x, i) => <button type="button" key={x} data-ziel={i ? `o-${i}` : "o-a"} aria-pressed={art === i - 1} onClick={() => setArt(i - 1)}>{x}</button>)}</div></div>
            <div className={a.orte}>
              {ORTE.map(([name], i) => (
                <section className={a.karte} key={name} data-blass={(art >= 0 && art !== i) || undefined}>
                  {foto(i)}
                  <b>{name}</b>
                  <p>{kopf([2, 0, 1][i])}{[zeiten[2], zeiten[0], zeiten[1]][i]}{marke(lage[[2, 0, 1][i]])}</p>
                </section>
              ))}
            </div>
            <section className={a.plan} data-art={art}>
              <span style={{ "--x": ["0%", "7%", "-7%", "3%"][art + 1], "--y": ["0%", "7%", "-6%", "-7%"][art + 1], "--s": art < 0 ? 1 : 1.24 } as CSSProperties}>
                {ORTE.map(([name], i) => <span key={name} className={a.nadel} data-an={art < 0 || art === i || undefined} style={{ left: `${[34, 64, 43][i]}%`, top: `${[34, 60, 70][i]}%` }}>{foto(i)}<b>{name}</b></span>)}
              </span>
              <small>© OpenStreetMap</small>
            </section>
          </div>
        )}
      </div>
      <span ref={zeiger} className={a.zeiger} aria-hidden><svg viewBox="0 0 20 20"><path d="M4 2.5 15.5 11l-5.3.9 3 5.6-2.1 1.1-3-5.7L4 16.6z" fill="#141414" stroke="#fff" strokeWidth="1.3" strokeLinejoin="round" /></svg></span>
    </div>
  );
}
