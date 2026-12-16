"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Funktionsabschnitt (Stefan, 16.12.2026): links ein langer Text in Überschrift-Schrift, der erste
 * Satz je Thema schwarz, der Rest grau, wichtige Dinge mit kleinem Zeichen. Rechts EIN heller
 * Apple-Container mit einzelnen Elementen aus der echten App (Ausschnitte), jedes klickbar und von
 * selbst wechselnd; das letzte verblasst nach unten. Kein Video, keine ganzen Bildschirme.
 * Ausschnitt: Pixel im Screen (780 x 1688).
 */
type Crop = { src: string; x0: number; y0: number; x1: number; y1: number };
type El = { a: Crop; b: Crop; fade?: boolean; plain?: boolean };
const c = (src: string, x0: number, y0: number, x1: number, y1: number): Crop => ({ src, x0, y0, x1, y1 });
const ELS: Record<"admin" | "worker", [El, El]> = {
  admin: [
    { a: c("kalender", 24, 420, 756, 1240), b: c("chat", 24, 280, 756, 1000) },
    { a: c("admin-heute", 24, 960, 756, 1688), b: c("aufgaben", 24, 390, 756, 990), fade: true },
  ],
  worker: [
    { a: c("heute", 52, 560, 727, 955), b: c("pause", 52, 561, 727, 1245), plain: true },
    { a: c("aufgaben", 24, 390, 756, 1060), b: c("fortschritt", 24, 390, 756, 1060), fade: true },
  ],
};

const ICON: Record<string, ReactNode> = {
  live: <><path d="M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" /><path d="M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0" /></>,
  material: <><path d="M4 12a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2l0 -7" /><path d="M6 10v-4a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v4" /><path d="M15 7h.01" /><path d="M18 9h.01" /><path d="M18 5h.01" /><path d="M21 3h.01" /></>,
  zettel: <><path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" /><path d="M12 12l3 2" /><path d="M12 7v5" /></>,
  schicht: <path d="M7 4v16l13 -8l-13 -8" />,
  aufgaben: <><path d="M3.5 5.5l1.5 1.5l2.5 -2.5" /><path d="M3.5 11.5l1.5 1.5l2.5 -2.5" /><path d="M3.5 17.5l1.5 1.5l2.5 -2.5" /><path d="M11 6l9 0" /><path d="M11 12l9 0" /><path d="M11 18l9 0" /></>,
  melden: <><path d="M10 5a2 2 0 0 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6" /><path d="M9 17v1a3 3 0 0 0 6 0v-1" /></>,
};

/** **fett** im Text wird schwarz, der Rest bleibt grau. */
function Rich({ s }: { s: string }) {
  return <>{s.split(/\*\*/).map((p, i) => (i % 2 ? <b key={i}>{p}</b> : <Fragment key={i}>{p}</Fragment>))}</>;
}

function Shot({ cr, on }: { cr: Crop; on: boolean }) {
  const w = cr.x1 - cr.x0;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={`bz-el-img${on ? " on" : ""}`} src={`/screens/${cr.src}.png`} alt="" draggable={false}
      style={{ width: `${(780 / w) * 100}cqw`, left: `${(-cr.x0 / w) * 100}cqw`, top: `${(-cr.y0 / w) * 100}cqw` }} />
  );
}

export default function BuehneApp({ k, ids }: { k: "admin" | "worker"; ids: string[]; phones?: [string, string] }) {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);
  const els = ELS[k];
  const [st, setSt] = useState<[boolean, boolean]>([false, false]);
  const [ping, setPing] = useState<[number, number]>([0, 0]);
  const [sicht, setSicht] = useState(false);
  const [play, setPlay] = useState(true);
  const [ruhig, setRuhig] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setRuhig(typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (typeof IntersectionObserver === "undefined") { el.classList.add("is-in"); setSicht(true); return; }
    const io = new IntersectionObserver((e) => {
      const v = e.some((x) => x.isIntersecting);
      setSicht(v);
      if (v) el.classList.add("is-in");
    }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const flip = useCallback((i: 0 | 1) => {
    setSt((s) => (i === 0 ? [!s[0], s[1]] : [s[0], !s[1]]));
    setPing((p) => (i === 0 ? [p[0] + 1, p[1]] : [p[0], p[1] + 1]));
  }, []);

  const turn = useRef(0);
  useEffect(() => {
    if (!play || !sicht || ruhig) return;
    const id = window.setInterval(() => { flip((turn.current++ % 2) as 0 | 1); }, 2800);
    return () => window.clearInterval(id);
  }, [play, sicht, ruhig, flip]);

  return (
    <section ref={box} className={`bz bz-${k}`} aria-label={`${t(`site.szenen.${k}.h2a`)} ${t(`site.szenen.${k}.h2b`)}`}>
      <h2 className="bz-h">
        {t(`site.szenen.${k}.h2a`)}
        <span>{t(`site.szenen.${k}.h2b`)}</span>
      </h2>
      <div className="bz-grid">
        <div className="bz-text">
          <p className="bz-big">
            {ids.map((id) => (
              <Fragment key={id}>
                <strong>{t(`site.szene.${id}`)}</strong>
                <i className="bz-ic" aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICON[id]}</svg></i>{" "}
                <span className="bz-soft"><Rich s={t(`site.szene.${id}.p`)} /></span>{" "}
              </Fragment>
            ))}
          </p>
        </div>
        <div className="bz-ui" aria-hidden>
          <div className={`bz-stage bz-stage-${k}`}>
            {els.map((e, i) => {
              const cr = st[i] ? e.b : e.a;
              const ar = `${cr.x1 - cr.x0} / ${cr.y1 - cr.y0}`;
              return (
                <button key={i} type="button" tabIndex={-1} className={`bz-el${e.fade ? " bz-fade" : ""}${e.plain ? " bz-plain" : ""}`} style={{ aspectRatio: ar }} onClick={() => flip(i as 0 | 1)}>
                  <Shot cr={e.a} on={!st[i]} />
                  <Shot cr={e.b} on={st[i]} />
                  <i key={ping[i]} className="bz-tap" />
                </button>
              );
            })}
            <button type="button" tabIndex={-1} className="bz-pp" onClick={() => setPlay((v) => !v)} aria-label={play ? "Pause" : "Play"}>
              {play
                ? <svg viewBox="0 0 10 10" width="8" height="8"><path d="M2 1h2v8H2zM6 1h2v8H6z" fill="currentColor" /></svg>
                : <svg viewBox="0 0 10 10" width="8" height="8"><path d="M2 1l7 4-7 4z" fill="currentColor" /></svg>}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
