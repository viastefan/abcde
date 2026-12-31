"use client";

import { useEffect, useRef, useState } from "react";
import { gesicht } from "./Gesichter";
import { SFlach } from "@/components/Logo";
import a from "./app.module.css";

/**
 * Die App im Fenster der neuen Startseite (Stefan, 30.12.2026): kein Video und kein Bild, sondern echte Flächen, gestochen scharf und zum Anklicken.
 * Hell, nur Weiß und Grau, Farbe selten: der ganze Grund ist zartgrau, die Seitenleiste steht direkt darauf, der Inhalt liegt als weißer Kasten mit runden Ecken und Rand oben, rechts und unten darin.
 * Solange niemand hineingreift, führt ein Zeiger vor, wie eine Schicht startet. Wer die Maus hineinbewegt oder tippt, übernimmt.
 * Alle Maße in em: die Schriftgröße hängt an der Fensterbreite (app.module.css), so bleibt alles im Verhältnis.
 * Die Bilder auf Nellos Seide stammen aus dieser Ansicht: node scripts/neu/app-bilder.cjs
 * Am Handy steht dieselbe App im Telefonrahmen (form="handy"): die Leiste liegt unten, die Karten stehen untereinander, statt des Mauszeigers tippt ein Finger-Punkt.
 * Verwandlung.tsx meldet am Fenster: `neu-wahl` (Ansicht 0 bis 4) und `neu-an` (Fenster steht groß da).
 */
export type AppTexte = Record<string, string>;
type Ansicht = "heute" | "plan" | "team" | "objekte";
type Schicht = "bereit" | "frage" | "laeuft" | "pause" | "fertig";
const ANSICHT: Ansicht[] = ["heute", "heute", "plan", "team", "objekte"];
const LEUTE = [["Marco Beispiel", "MB"], ["Kerstin Beispiel", "KB"], ["Petra Beispiel", "PB"], ["Lena Beispiel", "LB"]] as const;
const ORTE = [["Praxis Dr. Sommer", "praxis"], ["Büro am Stadtpark", "buero"], ["Kita Sonnenhof", "kita"]] as const;
/** Wochenplan: je Person die Tage (0 = Montag), Zeit und Objekt. */
const PLAN: [number[], string, number][] = [[[0, 1, 2, 3, 4], "11–15", 1], [[0, 2, 4], "07–10", 2], [[0, 1, 3], "13–14", 0], [[0, 1, 2, 3], "15–17", 2]];
const uhr = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

const Z = ({ d }: { d: string }) => <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const ZEICHEN: Record<Ansicht, string> = {
  heute: "M3.5 9 10 3.5 16.5 9v7a.5.5 0 0 1-.5.5h-3.5v-4.5h-5v4.5H4a.5.5 0 0 1-.5-.5z",
  plan: "M4 5h12a.5.5 0 0 1 .5.5V16a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V5.5A.5.5 0 0 1 4 5zM3.5 8.5h13M7 3.5v3M13 3.5v3",
  team: "M7.5 9.5a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5zM2.5 16.5c.3-2.6 2.3-4.2 5-4.2s4.7 1.6 5 4.2M13 4.3a2.6 2.6 0 0 1 0 5M14.6 12.6c1.6.5 2.6 1.9 2.9 3.9",
  objekte: "M4 16.5V4a.5.5 0 0 1 .5-.5h6a.5.5 0 0 1 .5.5v12.5M11 8.5h4.5a.5.5 0 0 1 .5.5v7.5M2.5 16.5h15M6.5 7h2M6.5 10h2M6.5 13h2M13.2 11.5h.6M13.2 14h.6",
};

export default function NeuApp({ t, locale, form }: { t: AppTexte; locale: string; form?: "handy" }) {
  const ref = useRef<HTMLDivElement>(null), zeiger = useRef<HTMLSpanElement>(null);
  const [ansicht, setAnsicht] = useState<Ansicht>("heute");
  const [schicht, setSchicht] = useState<Schicht>("bereit");
  const [sek, setSek] = useState(0);
  const [erledigt, setErledigt] = useState<number[]>([]);
  const [neu, setNeu] = useState<string[]>([]);
  const [einsatz, setEinsatz] = useState(false);
  const [art, setArt] = useState(-1);
  const frisch = useRef(() => {});
  frisch.current = () => { setAnsicht("heute"); setSchicht("bereit"); setSek(0); setErledigt([]); setNeu([]); setEinsatz(false); setArt(-1); };

  useEffect(() => {
    if (schicht !== "laeuft") return;
    const i = window.setInterval(() => setSek((x) => x + 1), 1000);
    return () => window.clearInterval(i);
  }, [schicht]);

  // Vorführung: läuft nur, wenn das Fenster groß dasteht und niemand hineingreift.
  useEffect(() => {
    const el = ref.current!, fenster = el.parentElement!, z = zeiger.current!;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
    let an = false, hand = false, lauf = 0, wieder = 0;
    const warte = (ms: number, nr: number) => new Promise<void>((ja, nein) => window.setTimeout(() => (nr === lauf ? ja() : nein()), ms));
    const zu = async (ziel: string, nr: number, danach = 900) => {
      const d = el.querySelector<HTMLElement>(`[data-ziel="${ziel}"]`);
      if (!d) return;
      const r = d.getBoundingClientRect(), f = el.getBoundingClientRect();
      z.style.left = `${((r.left + r.width * 0.5 - f.left) / f.width) * 100}%`; z.style.top = `${((r.top + r.height * 0.55 - f.top) / f.height) * 100}%`;
      await warte(820, nr);
      z.dataset.klick = ""; await warte(140, nr); d.click(); await warte(220, nr); delete z.dataset.klick;
      await warte(danach, nr);
    };
    const spiel = async () => {
      const nr = ++lauf;
      try {
        for (;;) {
          frisch.current(); z.dataset.an = "";
          await warte(1500, nr);
          await zu("start", nr, 700); await zu("ja", nr, 2600);
          await zu("a0", nr, 500); await zu("a1", nr, 1100);
          await zu("n-plan", nr, 1300); await zu("zelle", nr, 1700);
          await zu("n-team", nr, 2000); await zu("n-objekte", nr, 2200);
          await zu("n-heute", nr, 1200); await zu("ende", nr, 2600);
        }
      } catch { /* abgelöst */ }
    };
    const halt = () => { lauf++; delete z.dataset.an; delete z.dataset.klick; };
    const pruefen = () => { window.clearTimeout(wieder); if (an && !hand && !ruhig.matches) void spiel(); else halt(); };
    const aufAn = (e: Event) => { const neuAn = Boolean((e as CustomEvent).detail); if (neuAn !== an) { an = neuAn; pruefen(); } };
    const aufWahl = (e: Event) => { halt(); setAnsicht(ANSICHT[(e as CustomEvent<number>).detail] ?? "heute"); if (an && !hand && !ruhig.matches) wieder = window.setTimeout(pruefen, 4000); };
    const rein = (e: PointerEvent) => {
      if (!e.isTrusted) return;
      const neu = !hand; hand = true;
      if (neu) pruefen(); else window.clearTimeout(wieder);
      // Finger verlassen die Fläche nicht wie eine Maus: nach zwölf Sekunden Ruhe läuft die Vorführung wieder.
      if (e.pointerType !== "mouse") wieder = window.setTimeout(() => { hand = false; pruefen(); }, 12000);
    };
    const raus = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; window.clearTimeout(wieder); wieder = window.setTimeout(() => { hand = false; pruefen(); }, 9000); };
    fenster.addEventListener("neu-an", aufAn); fenster.addEventListener("neu-wahl", aufWahl);
    el.addEventListener("pointermove", rein); el.addEventListener("pointerdown", rein); el.addEventListener("pointerleave", raus);
    ruhig.addEventListener("change", pruefen);
    return () => { halt(); window.clearTimeout(wieder); fenster.removeEventListener("neu-an", aufAn); fenster.removeEventListener("neu-wahl", aufWahl); el.removeEventListener("pointermove", rein); el.removeEventListener("pointerdown", rein); el.removeEventListener("pointerleave", raus); ruhig.removeEventListener("change", pruefen); };
  }, []);

  const tag = (i: number) => new Date(Date.UTC(2026, 11, 28 + i));
  const kurz = (i: number) => tag(i).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(".", "");
  const datum = tag(0).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const geld = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(90.78);
  const dran = schicht === "laeuft" || schicht === "pause";
  const bild = (k: string) => k === "praxis" ? "/media/neu/app/raum-empfang.webp?v=2" /* echtes Foto, kein Behandlungsstuhl und keine Zeichnung (Stefan, 30.12.2026) */ : `/media/neu/app/raum-${k}.webp?v=1`;
  const kopf = (nr: number) => <span className={a.kopf} style={gesicht(LEUTE[nr][0])} aria-hidden />;
  const marke = (k: "live" | "fertig" | "geplant") => <span className={a.marke} data-k={k}>{k === "live" ? <i /> : null}{t[k === "live" ? "einsatz" : k]}</span>;
  const lage: ("live" | "fertig" | "geplant")[] = ["live", "fertig", schicht === "fertig" ? "fertig" : dran ? "live" : "geplant", "geplant"];
  const zeiten = [`${t.seit} 11:21`, "06:56 – 10:26", "13:00 – 14:00", "13:00 – 15:00"], wo = [1, 2, 0, 0];
  // Team-Einsatz: zwei am selben Ort, deren Zeiten sich überschneiden. Daraus ergibt sich das Kennzeichen von selbst (Stefan, 31.12.2026).
  const SPANNE = [[11.35, 13.63], [6.93, 10.43], [13, 14], [13, 15]];
  const partner = (i: number) => LEUTE.findIndex((_, j) => j !== i && wo[j] === wo[i] && SPANNE[j][0] < SPANNE[i][1] && SPANNE[i][0] < SPANNE[j][1]);
  const vor = (nr: number) => LEUTE[nr][0].split(" ")[0];
  const knopf = (k: Ansicht, wort: string) => (
    <button type="button" key={k} data-ziel={`n-${k}`} aria-current={ansicht === k ? "page" : undefined} onClick={() => setAnsicht(k)}><Z d={ZEICHEN[k]} />{wort}</button>
  );

  const stumm = (d: string, wort: string) => <span className={a.stumm} aria-hidden><Z d={d} />{wort}</span>;

  return (
    <div ref={ref} className={a.app} data-form={form} data-neu-app-ansicht={ansicht}>
      <span className={a.status} aria-hidden><b>13:38</b><i /><span><i /><i /><i /></span></span>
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
        <span className={a.ich}>{kopf(2)}<span><b>Petra Beispiel</b><small>Demo Reinigung GmbH</small></span></span>
      </aside>

      <div className={a.inhalt}>
        {ansicht === "heute" && (
          <div className={a.blatt} key="heute">
            <p className={a.titel}>{t.gruss} <span>{t.gruss2}</span></p>
            <p className={a.chips} aria-hidden>{([[t.rundgang], [t.nachtragen], [t.abwesend, "1"], [t.material], [t.aufgaben, "4"]] as [string, string?][]).map(([w, n]) => <span key={w}>{w}{n && <i>{n}</i>}</span>)}</p>
            <div className={a.zwei}>
              <section className={a.karte}>
                <small>{t.heute}, {datum}</small>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={bild("praxis")} alt="" loading="lazy" />
                <b>{ORTE[0][0]}</b>
                <p><span className={a.marke} data-k={dran ? "live" : "geplant"}>{dran ? <i /> : null}{dran ? t.laeuft : t.jetzt}</span>{dran ? <time data-steht={schicht === "pause" ? "" : undefined}>{uhr(sek)}</time> : t.uhr}</p>
                {schicht === "bereit" || schicht === "frage" ? (
                  <button type="button" className={a.haupt} data-ziel="start" onClick={() => setSchicht("frage")}><svg viewBox="0 0 12 12" aria-hidden><path d="M3 1.6v8.8L10.4 6z" fill="currentColor" /></svg>{t.start}</button>
                ) : schicht === "fertig" ? (
                  <div className={a.ende}><span><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3.5 8.5 6.7 11.5 12.5 5" /></svg>{t.beendet}<i>{uhr(sek)}</i></span><button type="button" className={a.neben} onClick={() => { setSchicht("bereit"); setSek(0); }}>{t.zurueck}</button></div>
                ) : (
                  <div className={a.laeuft}><button type="button" className={a.neben} onClick={() => setSchicht(schicht === "pause" ? "laeuft" : "pause")}>{schicht === "pause" ? t.weiter : t.pause}</button><button type="button" className={a.haupt} data-ziel="ende" onClick={() => setSchicht("fertig")}>{t.beenden}</button></div>
                )}
              </section>

              <section className={a.karte}>
                <header><b>{t.teamheute}</b><span className={a.live}><i />{t.live.replace("{n}", dran ? "2" : "1")}</span></header>
                <div className={a.zeit}>
                  <div className={a.stunden} aria-hidden>{["06", "09", "12", "15", "18"].map((h) => <span key={h}>{h}</span>)}</div>
                  {LEUTE.map(([name], i) => (
                    <div className={a.reihe} key={name}>
                      <span className={a.duo} data-zwei={partner(i) >= 0 || undefined}>{kopf(i)}{partner(i) >= 0 && <i style={gesicht(LEUTE[partner(i)][0])} aria-hidden />}</span>
                      <span className={a.wer}><b>{name}</b><small>{lage[i] === "fertig" ? t.fertig : ORTE[wo[i]][0]}{partner(i) >= 0 && <em> · {t.mit} {vor(partner(i))}</em>}</small></span>
                      <span className={a.bahn}><i data-k={lage[i]} data-team={partner(i) >= 0 || undefined} style={{ left: ["44.6%", "7.8%", "58.3%", "58.3%"][i], width: ["19%", "29.2%", "8.3%", "16.7%"][i] }} /></span>
                      <span className={a.dauer}>{["2 h 17 min", "3 h 30 min", dran || schicht === "fertig" ? uhr(sek).slice(3) : "13:00", "13:00"][i]}</span>
                    </div>
                  ))}
                  <span className={a.nun} aria-hidden><i>13:38</i></span>
                </div>
                <footer><span>{t.gearbeitet}<b>5 h 47 min</b></span><span>{t.lohn}<b>{geld}</b></span></footer>
              </section>
            </div>

            <section className={`${a.karte} ${a.liste}`}>
              <header><b>{t.aufgaben}</b><span>{erledigt.length} / 3</span></header>
              {[t.a1, t.a2, t.a3].map((x, i) => (
                <button type="button" key={x} data-ziel={`a${i}`} role="checkbox" aria-checked={erledigt.includes(i)} onClick={() => setErledigt((e) => (e.includes(i) ? e.filter((y) => y !== i) : [...e, i]))}>
                  <i aria-hidden><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.4 5 8.8 9.6 3.6" /></svg></i>
                  <span>{x}</span><small>{ORTE[0][0]}</small>{kopf(2)}
                </button>
              ))}
            </section>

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
            <p className={a.titel}>{t.plan} <span>{tag(0).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" })} – {tag(6).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" })}</span></p>
            <section className={`${a.karte} ${a.woche}`}>
              <div className={a.tage}><span />{[0, 1, 2, 3, 4, 5, 6].map((d) => <span key={d} data-heute={d === 0 ? "" : undefined}>{kurz(d)}<b>{tag(d).getUTCDate()}</b></span>)}</div>
              {LEUTE.map(([name], p) => (
                <div className={a.zeile} key={name}>
                  <span className={a.wer}>{kopf(p)}<b>{name.split(" ")[0]}</b></span>
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                    const k = `${p}-${d}`, fest = PLAN[p][0].includes(d), dazu = neu.includes(k);
                    return fest ? <span key={k} className={a.dienst}><b>{PLAN[p][1]}</b><small>{ORTE[PLAN[p][2]][0]}</small></span>
                      : <button type="button" key={k} className={dazu ? `${a.dienst} ${a.frisch}` : a.leer} data-ziel={p === 2 && d === 2 ? "zelle" : undefined} aria-label={`${name}, ${kurz(d)}`} aria-pressed={dazu} onClick={() => setNeu((n) => (dazu ? n.filter((y) => y !== k) : [...n, k]))}>{dazu ? <><b>{PLAN[p][1]}</b><small>{ORTE[PLAN[p][2]][0]}</small></> : <i aria-hidden>+</i>}</button>;
                  })}
                </div>
              ))}
            </section>
          </div>
        )}

        {ansicht === "team" && (
          <div className={a.blatt} key="team">
            <p className={a.titel}>{t.team} <span>{LEUTE.length}</span></p>
            <div className={a.wahl} role="group">{[t.alle, t.einsatz].map((x, i) => <button type="button" key={x} aria-pressed={einsatz === Boolean(i)} onClick={() => setEinsatz(Boolean(i))}>{x}</button>)}</div>
            <section className={`${a.karte} ${a.leute}`}>
              <div className={a.spalten}><span>{t.person}</span><span>{t.heute}</span><span>{t.status}</span></div>
              {LEUTE.map(([name], i) => (einsatz && lage[i] !== "live" ? null : (
                <div className={a.mensch} key={name}><span className={a.wer}>{kopf(i)}<b>{name}</b></span><span>{ORTE[wo[i]][0]}<small>{zeiten[i]}</small></span><span>{marke(lage[i])}</span></div>
              )))}
            </section>
          </div>
        )}

        {ansicht === "objekte" && (
          <div className={a.blatt} key="objekte">
            <p className={a.titel}>{t.objekte} <span>{ORTE.length}</span></p>
            <div className={a.wahl} role="group">{[t.alle, t.praxis, t.buero, t.kita].map((x, i) => <button type="button" key={x} aria-pressed={art === i - 1} onClick={() => setArt(i - 1)}>{x}</button>)}</div>
            <div className={a.orte}>
              {ORTE.map(([name, k], i) => (art >= 0 && art !== i ? null : (
                <section className={a.karte} key={name}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bild(k)} alt="" loading="lazy" />
                  <b>{name}</b>
                  <p>{kopf([2, 0, 3][i])}{[zeiten[2], zeiten[0], zeiten[3]][i]}{marke(lage[[2, 0, 3][i]])}</p>
                </section>
              )))}
            </div>
          </div>
        )}
      </div>
      <span ref={zeiger} className={a.zeiger} aria-hidden><svg viewBox="0 0 20 20"><path d="M4 2.5 15.5 11l-5.3.9 3 5.6-2.1 1.1-3-5.7L4 16.6z" fill="#141414" stroke="#fff" strokeWidth="1.3" strokeLinejoin="round" /></svg></span>
    </div>
  );
}
