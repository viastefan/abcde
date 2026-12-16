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
  { a: c("admin-heute", 24, 960, 756, 1688), b: c("aufgaben", 24, 390, 756, 990), fade: true },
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

/** Admin: zwei klickbare Ausschnitte aus der App, wechseln von selbst. */
function AdminElemente({ sicht }: { sicht: boolean }) {
  const [st, setSt] = useState<[boolean, boolean]>([false, false]);
  const [ping, setPing] = useState<[number, number]>([0, 0]);
  const [play, setPlay] = useState(true);
  const turn = useRef(0);
  const flip = useCallback((i: 0 | 1) => {
    setSt((s) => (i === 0 ? [!s[0], s[1]] : [s[0], !s[1]]));
    setPing((p) => (i === 0 ? [p[0] + 1, p[1]] : [p[0], p[1] + 1]));
  }, []);
  useEffect(() => {
    if (!play || !sicht) return;
    const id = window.setInterval(() => flip((turn.current++ % 2) as 0 | 1), 2800);
    return () => window.clearInterval(id);
  }, [play, sicht, flip]);
  return (
    <div className="bz-stage bz-stage-admin">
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
      <button type="button" tabIndex={-1} className="bz-pp" onClick={() => setPlay((v) => !v)} aria-label={play ? "Pause" : "Play"}>
        {play ? <svg viewBox="0 0 10 10" width="8" height="8"><path d="M2 1h2v8H2zM6 1h2v8H6z" fill="currentColor" /></svg> : <svg viewBox="0 0 10 10" width="8" height="8"><path d="M2 1l7 4-7 4z" fill="currentColor" /></svg>}
      </button>
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Putzfee: die Schicht-Karte. Vor dem Start klein; "Schicht starten" faehrt sie aus, der Inhalt laeuft live. */
function SchichtKarte({ sicht }: { sicht: boolean }) {
  const { t } = useT();
  const [run, setRun] = useState(false);
  const [sek, setSek] = useState(0);
  const [done, setDone] = useState(0);
  const [pause, setPause] = useState(false);
  const eigen = useRef(false);
  const TASKS = ["Wartezimmer + Empfang reinigen", "Behandlungsräume wischen", "Konferenzraum vorbereiten"];

  // Von selbst starten, bis jemand selbst klickt.
  useEffect(() => {
    if (!sicht || eigen.current || run) return;
    const id = window.setTimeout(() => { if (!eigen.current) setRun(true); }, 2600);
    return () => window.clearTimeout(id);
  }, [sicht, run]);
  useEffect(() => {
    if (!run) { setSek(0); setDone(0); setPause(false); return; }
    const id = window.setInterval(() => { if (!pause) setSek((s) => s + 1); }, 1000);
    return () => window.clearInterval(id);
  }, [run, pause]);
  useEffect(() => {
    if (!run) return;
    const id = window.setInterval(() => setDone((d) => Math.min(TASKS.length, d + 1)), 2600);
    return () => window.clearInterval(id);
  }, [run]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ende der Demo: nach allen Aufgaben wieder zuruecksetzen (nur im Auto-Lauf).
  useEffect(() => {
    if (!run || eigen.current || done < TASKS.length) return;
    const id = window.setTimeout(() => setRun(false), 3400);
    return () => window.clearTimeout(id);
  }, [run, done]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => { eigen.current = true; setRun(true); };
  const ende = () => { eigen.current = true; setRun(false); };
  return (
    <div className={`sk${run ? " is-run" : ""}`}>
      <div className="sk-top">
        <span className="sk-ic" aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M12 12v.01" /><path d="M3 13a20 20 0 0 0 18 0" /></svg></span>
        <span className="sk-tt"><b>Büro am Stadtpark</b><span>{run ? `seit 20:00 Uhr` : "20:00–22:00 Uhr"}</span></span>
        {run && <button type="button" tabIndex={-1} className="sk-chip" onClick={() => setPause((p) => !p)}>{pause ? "Weiter" : "Pause"}</button>}
      </div>
      {!run && <button type="button" tabIndex={-1} className="sk-start" onClick={start}><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden><path d="M7 4v16l13-8z" /></svg>{t("site.szene.schicht.btn")}</button>}
      <div className="sk-body" aria-hidden={!run}>
        <div className="sk-in">
          <p className="sk-lab">{pause ? "Arbeitszeit, angehalten" : "Arbeitszeit"}</p>
          <p className="sk-time">00:{pad(Math.floor(sek / 60) % 60)}:{pad(sek % 60)}</p>
          <ul className="sk-list">
            {TASKS.map((x, i) => (
              <li key={x} className={i < done ? "is-on" : ""}>
                <span className="sk-chk"><svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg></span>
                <b>{x}</b>
              </li>
            ))}
          </ul>
          <div className="sk-act"><button type="button" tabIndex={-1} className="sk-go" onClick={() => setPause((p) => !p)}>{pause ? "Weiterarbeiten" : "Pause"}</button><button type="button" tabIndex={-1} className="sk-end" onClick={ende}>Beenden</button></div>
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
          <strong>{t(`site.szene.${id}`)}</strong>
          <i className="bz-ic" aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICON[id]}</svg></i>{" "}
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

  const gehe = (i: number) => {
    const tr = track.current;
    if (!tr) return;
    const cd = tr.children[i] as HTMLElement;
    tr.scrollTo({ left: cd.offsetLeft - parseFloat(getComputedStyle(tr).paddingLeft), behavior: "smooth" });
    setAkt(i);
  };

  return (
    <section ref={sec} className="fsl" aria-label={t("site.szenen.admin.h2a")}>
      <div className="fsl-tabs" role="tablist" style={{ ["--i" as string]: akt }}>
        <span className="fsl-pill" aria-hidden />
        {slides.map((s, i) => (
          <button key={s.k} type="button" role="tab" aria-selected={akt === i} className={akt === i ? "is-on" : ""} onClick={() => gehe(i)}>
            {t(`site.szenen.${s.k}.tab`)}
          </button>
        ))}
      </div>
      <div ref={track} className="fsl-track">
        {slides.map((s, i) => (
          <article key={s.k} className={`fsl-card${s.k === "worker" ? " is-rev" : ""}`} aria-hidden={akt !== i ? undefined : undefined}>
            <div className="fsl-copy">
              <h2 className="bz-h">{t(`site.szenen.${s.k}.h2a`)}<span>{t(`site.szenen.${s.k}.h2b`)}</span></h2>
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
