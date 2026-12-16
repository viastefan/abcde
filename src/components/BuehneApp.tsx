"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import DotsIcon from "@/components/DotsIcon";
import SuccessSeal from "@/components/SuccessSeal";
import { AUFGABEN0, AufgabenLive, ChatLive, KalenderLive, UebersichtLive, type Aufgabe } from "@/components/BuehneLive";

/**
 * Funktionen als Slider (Stefan, 16.12.2026): zwei grosse Container nebeneinander (Admins,
 * Putzfeen), Putzfeen spiegelverkehrt; Liquid-Glass-Tabs links aussen schalten ohne Scrollen.
 * Links langer Text im Stil von .welt-big (erster Satz schwarz, Rest grau, kleine Zeichen),
 * rechts ein Element aus der App: Admin = Ausschnitte (klickbar), Putzfee = die Schicht-Karte,
 * die beim Start nach unten ausfaehrt und live laeuft. Farben aus den App-Tokens.
 */
/** Nur der erste Satz der Beschreibung (kurz halten); **fett** wird schwarz. */
function erster(s: string) {
  const i = s.search(/[.!?](\*\*)?(\s|$)/);
  return i > 0 ? s.slice(0, i + 1 + (s.slice(i + 1, i + 3) === "**" ? 2 : 0)) : s;
}
function Rich({ s }: { s: string }) {
  const parts = s.split(/\*\*/);
  if (parts.length % 2 === 0) parts.push("");
  return <>{parts.map((p, i) => (i % 2 ? <b key={i}>{p}</b> : <Fragment key={i}>{p}</Fragment>))}</>;
}

const OBJ_NAME = "Praxis Dr. Sommer";
const OBJ_ENDE = 178;

/** Kleines Objekt-Zeichen wie in der App: Farb-Kachel mit weissem Motiv (3D-Schatten), haengt zur Haelfte am Objektfoto. */
function ObjBadge({ className = "" }: { className?: string }) {
  return (
    <i className={`obj-badge ${className}`} aria-hidden>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18" /><path d="M9 8h1" /><path d="M9 12h1" /><path d="M9 16h1" /><path d="M14 8h1" /><path d="M14 12h1" /><path d="M14 16h1" /><path d="M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16" /></svg>
    </i>
  );
}

/** Objektfoto von aussen mit Badge, wie in der App. */
function ObjFoto({ size = 58 }: { size?: number }) {
  return (
    <span className="obj-foto" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/photos/einsatz-anfahrt-1.jpg" alt="" draggable={false} />
      <ObjBadge />
    </span>
  );
}

/** Szene 1 (Admin): der Bildschirm „Neues Objekt“ der App: Name eintippen, der Rest füllt sich selbst. */
function ObjektSzene({ n, speichern }: { n: number; speichern: () => void }) {
  const len = Math.max(0, Math.min(OBJ_NAME.length, n - 6));
  const gespeichert = n >= 100;
  const drueck = n >= 94 && n < 100;
  return (
    <div className={`bz-obj${n >= 102 ? " is-fertig" : ""}`} aria-hidden>
      <h4 className="bz-obj-h">Neues Objekt<span>Name eintippen, der Rest füllt sich selbst.</span></h4>
      <div className="bz-obj-feld is-name"><b>{OBJ_NAME.slice(0, len)}<i className={`bz-caret${n < 32 ? " is-on" : ""}`} /></b></div>
      <div className={`bz-obj-gruppe${n >= 34 ? " is-in" : ""}`}>
        <div className={n >= 34 ? "is-in" : ""}><small>Straße</small><b>Hauptstraße 12</b></div>
        <div className={`bz-obj-split${n >= 42 ? " is-in" : ""}`}><span><small>PLZ</small><b>80331</b></span><span><small>Ort</small><b>München</b></span></div>
      </div>
      <div className={`bz-obj-zeile${n >= 52 ? " is-in" : ""}`}>
        <ObjFoto size={52} />
        <span><b>Foto von außen</b><small>Standort gesetzt</small></span>
      </div>
      <div className={`bz-obj-zeile is-leute${n >= 64 ? " is-in" : ""}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="bz-obj-av" src="/kugel/p03.webp" alt="" draggable={false} />
        <span><b>Kerstin</b><small>Team</small></span>
      </div>
      <div className="bz-obj-bw">
        <button type="button" tabIndex={-1} onClick={speichern} className={`bz-obj-save${drueck ? " is-press" : ""}${gespeichert ? " is-ok" : ""}`}>
          {gespeichert ? "Objekt gespeichert" : "Objekt anlegen"}
        </button>
      </div>
      {n >= 102 && (
        <div className="bz-obj-fertig">
          <div className="bz-obj-glas">
            <div className="bz-obj-glas-bild">
              {n < 146 ? <DotsIcon key="d" src="/icons3d/objekte.png" size={92} grid={30} /> : <SuccessSeal key="s" size={62} />}
            </div>
            <b>{n < 146 ? "Objekt wird angelegt" : "Objekt angelegt"}</b>
            <small>Hauptstraße 12, München</small>
          </div>
        </div>
      )}
    </div>
  );
}

/** Admin: erst ein neues Objekt anlegen (live gebaut), dann zwei bedienbare Karten aus der App, die von selbst wechseln.
 *  Alles ist echt klickbar; die Szene läuft nebenher weiter. Wer eine Karte bedient, hält deren Wechsel kurz an. */
function AdminElemente({ sicht }: { sicht: boolean }) {
  const [st, setSt] = useState<[boolean, boolean]>([false, false]);
  // Jede der zwei Karten lässt sich einzeln anhalten (Pause oben rechts); die Szene läuft, solange mindestens eine läuft.
  const [pl, setPl] = useState<[boolean, boolean]>([true, true]);
  const play = pl[0] || pl[1];
  const [szene, setSzene] = useState<"obj" | "app">("obj");
  const [n, setN] = useState(0);
  const [liste, setListe] = useState<Aufgabe[]>(AUFGABEN0);
  const turn = useRef(0);
  const halt = useRef<[number, number]>([0, 0]);
  const flip = useCallback((i: 0 | 1) => {
    setSt((s) => (i === 0 ? [!s[0], s[1]] : [s[0], !s[1]]));
  }, []);
  const touch = useCallback((i: 0 | 1) => () => { halt.current[i] = Date.now() + 9000; }, []);
  const touch0 = touch(0), touch1 = touch(1);
  // Szene 1: Takt für das Tippen und Hinzufügen.
  useEffect(() => {
    if (!play || !sicht || szene !== "obj") return;
    const id = window.setInterval(() => setN((v) => {
      if (v >= OBJ_ENDE) { setSzene("app"); turn.current = 0; return v; }
      return v + 1;
    }), 46);
    return () => window.clearInterval(id);
  }, [play, sicht, szene]);
  // Szene 2: die Karten wechseln, danach wieder von vorn. Eine Karte, die gerade bedient wird, bleibt stehen.
  useEffect(() => {
    if (!play || !sicht || szene !== "app") return;
    const id = window.setInterval(() => {
      const jetzt = Date.now();
      const i = (turn.current % 2) as 0 | 1;
      if (turn.current >= 4) {
        if (jetzt < halt.current[0] || jetzt < halt.current[1]) return;
        setSzene("obj"); setN(0); return;
      }
      turn.current++;
      if (pl[i] && jetzt >= halt.current[i]) flip(i);
    }, 1900);
    return () => window.clearInterval(id);
  }, [play, sicht, szene, flip, pl]);
  // Tippen auf eine freie Stelle der Karte wechselt die Ansicht von Hand.
  const frei = (i: 0 | 1) => (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, input, a, form, li")) return;
    halt.current[i] = Date.now() + 9000;
    flip(i);
  };
  const karten = [
    [<KalenderLive key="k" touch={touch0} />, <ChatLive key="c" touch={touch0} />],
    [<AufgabenLive key="a" liste={liste} setListe={setListe} touch={touch1} />, <UebersichtLive key="u" liste={liste} touch={touch1} />],
  ] as const;
  return (
    <div className="bz-stage bz-stage-admin">
      <div className={`bz-scene${szene === "obj" ? " is-on" : ""}`}><ObjektSzene n={n} speichern={() => setN((v) => Math.max(v, 94))} /></div>
      <div className={`bz-scene bz-scene-app${szene === "app" ? " is-on" : ""}`}>
        <div className="bz-duo">
          {karten.map((paar, i) => (
            <div key={i} className={`bz-el bz-live${pl[i] ? "" : " is-halt"}`} onClick={frei(i as 0 | 1)}>
              <button type="button" tabIndex={-1} className="bz-pp" onClick={(e) => { e.stopPropagation(); setPl((v) => (i === 0 ? [!v[0], v[1]] : [v[0], !v[1]])); }} aria-label={pl[i] ? "Pause" : "Play"}>
                {pl[i] ? <svg viewBox="0 0 10 10" width="8" height="8"><path d="M2 1h2v8H2zM6 1h2v8H6z" fill="currentColor" /></svg> : <svg viewBox="0 0 10 10" width="8" height="8"><path d="M2 1l7 4-7 4z" fill="currentColor" /></svg>}
              </button>
              <div className="bzl-stack">
                <div className={`bzl-view${!st[i] ? " on" : ""}`} inert={st[i]}>{paar[0]}</div>
                <div className={`bzl-view${st[i] ? " on" : ""}`} inert={!st[i]}>{paar[1]}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const hms = (sec: number) => `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;

/** Fällige Aufgaben, nach Priorität sortiert (Hoch zuerst). Reinigung hakt nicht alles täglich ab, nur was fällig ist. */
const FAELLIG = [
  { t: "Behandlungsräume wischen", pr: "Hoch", at: 1700 },
  { t: "Wartezimmer + Empfang reinigen", pr: "Normal", at: 3000 },
  { t: "Papierkörbe leeren", pr: "Niedrig", at: 6400 },
];
/** Drehbuch der Demo in Millisekunden (Echtzeit); die Arbeitszeit läuft dabei schneller. */
const PAUSE_VON = 4000, PAUSE_BIS = 5300, ENDE = 7800, ZURUECK = 7800 + 3000;
const SIM = 860; // nur noch für die Pause
const ARBEIT_ENDE = 3 * 3600; // Arbeitszeit am Ende der Demo: 3:00:00
const EFF_GESAMT = ENDE - (PAUSE_BIS - PAUSE_VON); // reine Laufzeit ohne Pause

type Phase = "idle" | "run" | "ende";

/** Putzfee: die Schicht-Karte aus der App. Vor dem Start klein, dann fährt sie aus und läuft von selbst durch:
 *  fällige Aufgaben nach Priorität, Pause, Beenden, Feierabend-Satz und Verdienst. */
function SchichtKarte({ sicht }: { sicht: boolean }) {
  const { t } = useT();
  const [phase, setPhase] = useState<Phase>("idle");
  const [ms, setMs] = useState(0);
  const [eigen, setEigen] = useState(false);
  const [pauseHand, setPauseHand] = useState(false);

  // Von selbst starten, bis jemand selbst klickt.
  useEffect(() => {
    if (!sicht || eigen || phase !== "idle") return;
    const id = window.setTimeout(() => setPhase("run"), 1200);
    return () => window.clearTimeout(id);
  }, [sicht, eigen, phase]);

  useEffect(() => {
    if (phase !== "run") return;
    setMs(0);
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const d = performance.now() - t0;
      setMs(d);
      if (!eigen && d >= ENDE) setPhase("ende");
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, eigen]);

  useEffect(() => {
    if (phase !== "ende" || eigen) return;
    const id = window.setTimeout(() => { setPhase("idle"); setMs(0); }, ZURUECK - ENDE);
    return () => window.clearTimeout(id);
  }, [phase, eigen]);

  const inPause = pauseHand || (!eigen && ms >= PAUSE_VON && ms < PAUSE_BIS);
  // Arbeitszeit: in der Pause steht sie still.
  // Läuft zuerst langsam an, dann ziehen die Stunden schnell vorbei – bis 3:00:00, dann Stopp.
  const effMs = Math.min(ms, ENDE) - (!eigen ? Math.max(0, Math.min(ms, PAUSE_BIS) - PAUSE_VON) : 0);
  const arbeit = Math.floor(ARBEIT_ENDE * Math.pow(Math.max(0, Math.min(1, effMs / EFF_GESAMT)), 2.6));
  const pauseSek = !eigen ? Math.floor(Math.max(0, Math.min(ms, PAUSE_BIS) - PAUSE_VON) / 1000 * SIM / 4) : 0;
  const erledigt = (i: number) => ms >= FAELLIG[i].at;
  const offen = FAELLIG.filter((_, i) => !erledigt(i)).length;
  const run = phase !== "idle";
  const start = () => { setEigen(true); setPhase("run"); };
  const ende = () => { setEigen(false); setPauseHand(false); setPhase(phase === "run" ? "ende" : "idle"); };
  const stunden = arbeit / 3600;
  const lohn = (Math.round(stunden * 18 * 100) / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className={`sk${run ? " is-run" : ""}${phase === "ende" ? " is-ende" : ""}`}>
      <div className="sk-top">
        <ObjFoto size={60} />
        <span className="sk-tt"><b>Büro am Stadtpark</b><span>{phase === "idle" ? "20:00–22:00 Uhr" : phase === "ende" ? "Schicht beendet" : "seit 20:00 Uhr"}</span></span>
        {phase === "run" && <button type="button" tabIndex={-1} className="sk-chip" onClick={() => setPauseHand((p) => !p)}>{inPause ? "Weiter" : "Pause"}</button>}
      </div>
      {phase === "idle" && <button type="button" tabIndex={-1} className="sk-start" onClick={start}><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden><path d="M7 4v16l13-8z" /></svg>{t("site.szene.schicht.btn")}</button>}
      <div className="sk-body" aria-hidden={!run}>
        <div className="sk-in">
          {phase === "ende" ? (
            <div className="sk-sum">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="sk-sum-ic" src="/icons3d/geld.png" alt="" draggable={false} />
              <p className="sk-sum-satz">Deine Sorgfalt sieht man, auch heute wieder.</p>
              <dl>
                <div><dt>Arbeitszeit</dt><dd>{hms(arbeit)}</dd></div>
                <div><dt>Pause</dt><dd>{hms(Math.max(pauseSek, 900))}</dd></div>
                <div><dt>Stundenlohn</dt><dd>18,00 €</dd></div>
                <div className="is-sum"><dt>Verdienst heute</dt><dd>{lohn} €</dd></div>
              </dl>
            </div>
          ) : (
            <>
              <div className="sk-time-row">
                <div>
                  <p className="sk-lab">{inPause ? "Pause läuft" : "Arbeitszeit"}</p>
                  <p className="sk-time">{inPause ? hms(pauseSek) : hms(arbeit)}</p>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className={`sk-live${inPause ? " is-pause" : ""}`} src={inPause ? "/icons3d/sanduhr.png" : "/icons3d/uhr.png"} alt="" draggable={false} />
              </div>
              <div className="sk-list-head"><span>Fällig heute</span><span>{offen === 0 ? "Alles erledigt" : `${offen} offen`}</span></div>
              <ul className="sk-list">
                {FAELLIG.map((x, i) => (
                  <li key={x.t} className={`${erledigt(i) ? "is-on" : ""}${ms >= x.at - 1800 || eigen ? " is-in" : ""}`}>
                    <span className="sk-chk"><svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg></span>
                    <b>{x.t}</b>
                    <em className={`sk-pr is-${x.pr.toLowerCase()}`}>{x.pr}</em>
                  </li>
                ))}
              </ul>
              <div className="sk-act"><button type="button" tabIndex={-1} className="sk-go" onClick={() => setPauseHand((p) => !p)}>{inPause ? "Weiterarbeiten" : "Pause"}</button><button type="button" tabIndex={-1} className="sk-end" onClick={ende}>Beenden</button></div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

type Slide = { k: "admin" | "worker"; ids: string[] };

function Text({ ids }: { ids: string[] }) {
  const { t } = useT();
  return (
    <p className="bz-big">
      {ids.map((id, n) => (
        <Fragment key={id}>
          <strong className={n ? "bz-gr" : undefined}>{t(`site.szene.${id}`)}</strong>{" "}
        </Fragment>
      ))}
    </p>
  );
}

export default function BuehneApp({ admin, worker }: { admin: string[]; worker: string[] }) {
  const { t } = useT();
  const sec = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [akt, setAkt] = useState(0);
  const [sicht, setSicht] = useState(false);
  const slides: Slide[] = [{ k: "admin", ids: admin }, { k: "worker", ids: worker }];

  useEffect(() => {
    const el = sec.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSicht(true); return; }
    const io = new IntersectionObserver((e) => setSicht(e.some((x) => x.isIntersecting)), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const tr = track.current;
    if (!tr) return;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const cards = Array.from(tr.children) as HTMLElement[];
        const x = tr.scrollLeft + parseFloat(getComputedStyle(tr).paddingLeft);
        let best = 0, d = Infinity;
        cards.forEach((cd, i) => { const dd = Math.abs(cd.offsetLeft - x); if (dd < d) { d = dd; best = i; } });
        setAkt(best);
      });
    };
    tr.addEventListener("scroll", on, { passive: true });
    return () => { tr.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, []);

  const moved = useRef(false);
  useEffect(() => { moved.current = true; }, [akt]);
  const anim = useRef(0);
  const gehe = (i: number) => {
    const tr = track.current;
    if (!tr) return;
    const cd = tr.children[i] as HTMLElement;
    const ziel = cd.offsetLeft - parseFloat(getComputedStyle(tr).paddingLeft);
    setAkt(i);
    cancelAnimationFrame(anim.current);
    const von = tr.scrollLeft, d = ziel - von;
    if (Math.abs(d) < 2) return;
    // Eigene sanfte Kurve; Einrasten währenddessen aus, damit nichts ruckelt.
    tr.style.scrollSnapType = "none";
    const t0 = performance.now(), dauer = 760;
    const ease = (x: number) => 1 - Math.pow(1 - x, 4);
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dauer);
      tr.scrollLeft = von + d * ease(k);
      if (k < 1) anim.current = requestAnimationFrame(step);
      else tr.style.scrollSnapType = "";
    };
    anim.current = requestAnimationFrame(step);
  };
  const hov = useRef<ReturnType<typeof setTimeout> | null>(null);
  const schweben = (i: number) => {
    if (hov.current) clearTimeout(hov.current);
    hov.current = setTimeout(() => { if (i !== akt) gehe(i); }, 140);
  };

  return (
    <section ref={sec} className="fsl" aria-label={t("site.szenen.admin.h2a")}>
      <div className="fsl-head">
        <h2 className="bz-h fsl-title">{t("site.szenen.h2a")} <span>{t("site.szenen.h2b")}</span></h2>
        <div className="fsl-tabs" role="tablist" style={{ ["--i" as string]: akt }}>
          <span className="fsl-pill" aria-hidden><i key={akt} className={moved.current ? (akt === 0 ? "to-l" : "to-r") : ""} /></span>
          {slides.map((s, i) => (
            <button key={s.k} type="button" role="tab" aria-selected={akt === i} className={akt === i ? "is-on" : ""} onClick={() => gehe(i)} onMouseEnter={() => schweben(i)} onMouseLeave={() => { if (hov.current) clearTimeout(hov.current); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="fsl-ti" src={`/icons3d/${s.k === "admin" ? "aufgaben" : "wischmop"}.png`} alt="" draggable={false} />
              {t(`site.szenen.${s.k}.tab`)}
            </button>
          ))}
        </div>
      </div>
      <div ref={track} className="fsl-track">
        {slides.map((s, i) => (
          <article key={s.k} className={`fsl-card${s.k === "worker" ? " is-rev" : ""}`} aria-hidden={akt !== i ? undefined : undefined}>
            <div className="fsl-copy">
              <h3 className="bz-h fsl-kurz"><span className="fsl-h1l">{t(`site.szenen.${s.k}.h2a`).replace(/\.$/, "")}.</span></h3>
              <Text ids={s.ids} />
            </div>
            <div className="fsl-vis">
              {s.k === "admin" ? <AdminElemente sicht={sicht && akt === i} /> : <SchichtKarte sicht={sicht && akt === i} />}
            </div>
          </article>
        ))}
      </div>
      <div className="sl-nav" aria-hidden={false}>
        <button type="button" className="sl-nav-b" aria-label="Zurück" disabled={akt === 0} onClick={() => gehe(Math.max(0, akt - 1))}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7"/></svg></button>
        <button type="button" className="sl-nav-b" aria-label="Weiter" disabled={akt === slides.length - 1} onClick={() => gehe(Math.min(slides.length - 1, akt + 1))}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7"/></svg></button>
      </div>
    </section>
  );
}
