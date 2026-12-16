"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Funktionen als Slider (Stefan, 16.12.2026): zwei grosse Container nebeneinander (Admins,
 * Putzfeen), Putzfeen spiegelverkehrt; Liquid-Glass-Tabs links aussen schalten ohne Scrollen.
 * Links langer Text im Stil von .welt-big (erster Satz schwarz, Rest grau, kleine Zeichen),
 * rechts ein Element aus der App: Admin = Ausschnitte (klickbar), Putzfee = die Schicht-Karte,
 * die beim Start nach unten ausfaehrt und live laeuft. Farben aus den App-Tokens.
 */
type Crop = { src: string; x0: number; y0: number; x1: number; y1: number };
type El = { a: Crop; b: Crop; fade?: boolean };
const c = (src: string, x0: number, y0: number, x1: number, y1: number): Crop => ({ src, x0, y0, x1, y1 });
const ADMIN_ELS: [El, El] = [
  { a: c("kalender", 24, 420, 756, 1240), b: c("chat", 24, 280, 756, 1000) },
  { a: c("admin-heute", 24, 1112, 756, 1688), b: c("aufgaben", 24, 390, 756, 990), fade: true },
];

const ICON: Record<string, ReactNode> = {
  live: <><path d="M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" /><path d="M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0" /></>,
  material: <><path d="M4 12a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2l0 -7" /><path d="M6 10v-4a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v4" /><path d="M15 7h.01" /><path d="M18 9h.01" /><path d="M18 5h.01" /><path d="M21 3h.01" /></>,
  zettel: <><path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" /><path d="M12 12l3 2" /><path d="M12 7v5" /></>,
  schicht: <path d="M7 4v16l13 -8l-13 -8" />,
  aufgaben: <><path d="M3.5 5.5l1.5 1.5l2.5 -2.5" /><path d="M3.5 11.5l1.5 1.5l2.5 -2.5" /><path d="M3.5 17.5l1.5 1.5l2.5 -2.5" /><path d="M11 6l9 0" /><path d="M11 12l9 0" /><path d="M11 18l9 0" /></>,
  melden: <><path d="M10 5a2 2 0 0 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6" /><path d="M9 17v1a3 3 0 0 0 6 0v-1" /></>,
};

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

function Shot({ cr, on }: { cr: Crop; on: boolean }) {
  const w = cr.x1 - cr.x0;
  const pos = { width: `${(780 / w) * 100}cqw`, left: `${(-cr.x0 / w) * 100}cqw`, top: `${(-cr.y0 / w) * 100}cqw` };
  // Im Dunkelmodus wird der Ausschnitt umgekehrt; das Profilfoto kommt deshalb ungefiltert als Kreis darueber.
  const av = cr.src === "chat" ? { x: 80, y: 370, r: 48 } : null;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={`bz-el-img${on ? " on" : ""}`} src={`/screens/${cr.src}.png`} alt="" draggable={false} style={pos} />
      {av && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className={`bz-el-img bz-av${on ? " on" : ""}`} src={`/screens/${cr.src}.png`} alt="" draggable={false}
          style={{ ...pos, clipPath: `circle(${(av.r / w) * 100}cqw at ${((av.x - cr.x0) / w) * 100}cqw ${((av.y - cr.y0) / w) * 100}cqw)` }} />
      )}
    </>
  );
}

const OBJ_NAME = "Praxis Dr. Sommer";
const OBJ_ENDE = 118;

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
function ObjektSzene({ n }: { n: number }) {
  const len = Math.max(0, Math.min(OBJ_NAME.length, n - 6));
  const gespeichert = n >= 100;
  const drueck = n >= 94 && n < 100;
  return (
    <div className="bz-obj" aria-hidden>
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
      <button type="button" tabIndex={-1} className={`bz-obj-save${drueck ? " is-press" : ""}${gespeichert ? " is-ok" : ""}`}>
        {gespeichert ? "Objekt gespeichert" : "Objekt anlegen"}
      </button>
      {gespeichert && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="bz-obj-ok" src="/icons3d/objekte.png" alt="" draggable={false} />
      )}
    </div>
  );
}

/** Admin: erst ein neues Objekt anlegen (live gebaut), dann zwei klickbare Ausschnitte aus der App, die von selbst wechseln. */
function AdminElemente({ sicht }: { sicht: boolean }) {
  const [st, setSt] = useState<[boolean, boolean]>([false, false]);
  const [ping, setPing] = useState<[number, number]>([0, 0]);
  const [play, setPlay] = useState(true);
  const [szene, setSzene] = useState<"obj" | "app">("obj");
  const [n, setN] = useState(0);
  const turn = useRef(0);
  const flip = useCallback((i: 0 | 1) => {
    setSt((s) => (i === 0 ? [!s[0], s[1]] : [s[0], !s[1]]));
    setPing((p) => (i === 0 ? [p[0] + 1, p[1]] : [p[0], p[1] + 1]));
  }, []);
  // Szene 1: Takt für das Tippen und Hinzufügen.
  useEffect(() => {
    if (!play || !sicht || szene !== "obj") return;
    const id = window.setInterval(() => setN((v) => {
      if (v >= OBJ_ENDE) { setSzene("app"); turn.current = 0; return v; }
      return v + 1;
    }), 46);
    return () => window.clearInterval(id);
  }, [play, sicht, szene]);
  // Szene 2: die App-Ausschnitte wechseln, danach wieder von vorn.
  useEffect(() => {
    if (!play || !sicht || szene !== "app") return;
    const id = window.setInterval(() => {
      if (turn.current >= 4) { setSzene("obj"); setN(0); return; }
      flip((turn.current++ % 2) as 0 | 1);
    }, 1900);
    return () => window.clearInterval(id);
  }, [play, sicht, szene, flip]);
  return (
    <div className="bz-stage bz-stage-admin">
      <div className={`bz-scene${szene === "obj" ? " is-on" : ""}`}><ObjektSzene n={n} /></div>
      <div className={`bz-scene bz-scene-app${szene === "app" ? " is-on" : ""}`}>
        {ADMIN_ELS.map((e, i) => {
          const cr = st[i] ? e.b : e.a;
          return (
            <button key={i} type="button" tabIndex={-1} className={`bz-el${e.fade ? " bz-fade" : ""}`} style={{ aspectRatio: `${cr.x1 - cr.x0} / ${cr.y1 - cr.y0}` }} onClick={() => { setPlay(false); flip(i as 0 | 1); }}>
              <Shot cr={e.a} on={!st[i]} />
              <Shot cr={e.b} on={st[i]} />
              <i key={ping[i]} className="bz-tap" />
            </button>
          );
        })}
      </div>
      <button type="button" tabIndex={-1} className="bz-pp" onClick={() => setPlay((v) => !v)} aria-label={play ? "Pause" : "Play"}>
        {play ? <svg viewBox="0 0 10 10" width="8" height="8"><path d="M2 1h2v8H2zM6 1h2v8H6z" fill="currentColor" /></svg> : <svg viewBox="0 0 10 10" width="8" height="8"><path d="M2 1l7 4-7 4z" fill="currentColor" /></svg>}
      </button>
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
const SIM = 860; // 1 s Echtzeit = 560 s Arbeitszeit → 12 s ≈ 1:50 Std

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
  const arbeit = Math.floor((Math.min(ms, ENDE) - (!eigen ? Math.max(0, Math.min(ms, PAUSE_BIS) - PAUSE_VON) : 0)) / 1000 * SIM);
  const pauseSek = !eigen ? Math.floor(Math.max(0, Math.min(ms, PAUSE_BIS) - PAUSE_VON) / 1000 * SIM / 4) : 0;
  const erledigt = (i: number) => ms >= FAELLIG[i].at;
  const offen = FAELLIG.filter((_, i) => !erledigt(i)).length;
  const run = phase !== "idle";
  const start = () => { setEigen(true); setPhase("run"); };
  const ende = () => { setEigen(false); setPauseHand(false); setPhase(phase === "run" ? "ende" : "idle"); };
  const stunden = Math.max(arbeit, 6600) / 3600;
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
                <div><dt>Arbeitszeit</dt><dd>{hms(Math.max(arbeit, 6600))}</dd></div>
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
              <p className="sk-next">3 weitere Aufgaben sind noch nicht fällig, die nächste am Donnerstag.</p>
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
      {ids.map((id) => (
        <Fragment key={id}>
          <strong>{(() => { const w = t(`site.szene.${id}`); const k = w.indexOf(" "); return (<><span className="bz-nb"><i className="bz-ic" aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICON[id]}</svg></i>{k < 0 ? w : w.slice(0, k)}</span>{k < 0 ? "" : w.slice(k)}</>); })()}</strong>{" "}
          <span className="bz-soft"><Rich s={erster(t(`site.szene.${id}.p`))} /></span>{" "}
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
              <img className="fsl-ti" src={`/icons3d/${s.k === "admin" ? "kalender" : "wischmop"}.png`} alt="" draggable={false} />
              {t(`site.szenen.${s.k}.tab`)}
            </button>
          ))}
        </div>
      </div>
      <div ref={track} className="fsl-track">
        {slides.map((s, i) => (
          <article key={s.k} className={`fsl-card${s.k === "worker" ? " is-rev" : ""}`} aria-hidden={akt !== i ? undefined : undefined}>
            <div className="fsl-copy">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="fsl-hi" src={`/icons3d/${s.k === "admin" ? "kalender" : "wischmop"}.png`} alt="" draggable={false} />
              <h3 className="bz-h">{t(`site.szenen.${s.k}.h2a`)}<span>{t(`site.szenen.${s.k}.h2b`)}</span></h3>
              <Text ids={s.ids} />
            </div>
            <div className="fsl-vis">
              {s.k === "admin" ? <AdminElemente sicht={sicht && akt === i} /> : <SchichtKarte sicht={sicht && akt === i} />}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
