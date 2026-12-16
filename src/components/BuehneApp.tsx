"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Funktionsabschnitt (Stefan, 16.12.2026): rechts keine ganzen Bildschirme und kein Video, nur
 * einzelne Elemente aus der echten App, ausgeschnitten aus den App-Screens. Jedes Element ist
 * klickbar und wechselt in den nächsten Zustand (z. B. Schicht starten, dann läuft die Zeit).
 * Von selbst wechseln sie reihum, bis jemand klickt. Alles in Grau, winziger Play/Pause-Knopf.
 * Ausschnitt: x0..x1 und y0..y1 in Pixeln des Screens (780 x 1688).
 */
type Crop = { src: string; y0: number; y1: number };
type El = { a: Crop; b: Crop };
const X0 = 24, X1 = 756;
const ELS: Record<"admin" | "worker", [El, El]> = {
  admin: [
    { a: { src: "admin-heute", y0: 310, y1: 1110 }, b: { src: "pause", y0: 384, y1: 1184 } },
    { a: { src: "kalender", y0: 330, y1: 1230 }, b: { src: "chat", y0: 200, y1: 1100 } },
  ],
  worker: [
    { a: { src: "heute", y0: 384, y1: 1184 }, b: { src: "pause", y0: 384, y1: 1184 } },
    { a: { src: "aufgaben", y0: 300, y1: 1100 }, b: { src: "fortschritt", y0: 300, y1: 1100 } },
  ],
};

function Shot({ c, on }: { c: Crop; on: boolean }) {
  const w = X1 - X0, h = c.y1 - c.y0;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={`bz-el-img${on ? " on" : ""}`} src={`/screens/${c.src}.png`} alt="" draggable={false} loading="lazy"
      style={{ width: `${(780 / w) * 100}%`, left: `${(-X0 / w) * 100}%`, top: `${(-c.y0 / h) * 100}%`, height: "auto" }} />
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

  // Reihum: erst das eine, dann das andere Element.
  const turn = useRef(0);
  useEffect(() => {
    if (!play || !sicht || ruhig) return;
    const id = window.setInterval(() => { flip((turn.current++ % 2) as 0 | 1); }, 2600);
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
          <p className="bz-big">{ids.map((id) => t(`site.szene.${id}`)).join(" ")}</p>
        </div>
        <div className="bz-ui" aria-hidden>
          <div className="bz-stage">
            {els.map((e, i) => {
              const c = e.a, hh = (c.y1 - c.y0) / (X1 - X0);
              return (
                <button key={i} type="button" tabIndex={-1} className={`bz-el bz-el-${i}`} style={{ aspectRatio: `${X1 - X0} / ${c.y1 - c.y0}` }} onClick={() => flip(i as 0 | 1)} data-h={hh.toFixed(2)}>
                  <Shot c={e.a} on={!st[i]} />
                  <Shot c={e.b} on={st[i]} />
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
