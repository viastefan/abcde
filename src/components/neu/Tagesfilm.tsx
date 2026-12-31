"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import { Objekte, Plan, Rechnung, Rundgang, Schicht, TeamLive } from "./Szenen";
import s from "./tagesfilm.module.css";

/**
 * Funktionen als ein Arbeitstag (Stefan, 31.12.2026: „überrasch mit Modernität, alles ultra krass, seriös auch"): die Uhr rollt weiter, das gemalte Licht wechselt vom Morgen zum Abend und die passende Ansicht der App kommt nach vorn.
 * Läuft von selbst, solange man die Bühne sieht. Ein Tipp auf eine Uhrzeit oder ein Wisch zur Seite übernimmt und hält an. Die Bühne klebt NICHT: das Scrollen wird nirgends aufgehalten (Stefan, 31.12.2026).
 * Texte sind die der bisherigen Funktionen-Seite (site.fs.*). `hell`: dunkle Schrift auf hellem Bild.
 */
const STUFEN: { k: string; zeit: string; bild: string; hell?: boolean; szene: ReactNode }[] = [
  { k: "plan", zeit: "05:40", bild: "fluss", szene: <Plan /> },
  { k: "zeiten", zeit: "06:02", bild: "rose", hell: true, szene: <Schicht /> },
  { k: "kontrolle", zeit: "10:04", bild: "licht", hell: true, szene: <Rundgang /> },
  { k: "team", zeit: "11:30", bild: "meer", szene: <TeamLive /> },
  { k: "objekte", zeit: "13:15", bild: "sand", hell: true, szene: <Objekte /> },
  { k: "rechnungen", zeit: "16:30", bild: "tarif-plus", szene: <Rechnung /> },
];
const N = STUFEN.length;
const Ziffer = ({ z }: { z: string }) => <i style={{ "--z": +z } as CSSProperties}><u>{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => <b key={x}>{x}</b>)}</u></i>;

/** Sekunden je Bild. */
const DAUER = 5.2;

export default function Tagesfilm() {
  const { t } = useT();
  const raum = useRef<HTMLElement>(null), [n, setN] = useState(0), [da, setDa] = useState(false), [hand, setHand] = useState(false), wisch = useRef<[number, number] | null>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setDa(e.isIntersecting), { threshold: 0.3 });
    io.observe(raum.current!);
    return () => io.disconnect();
  }, []);
  const zu = (k: number) => { setHand(true); setN((k + N) % N); };
  const [st, mi] = STUFEN[n].zeit.split(":");
  return (
    <section ref={raum} className={s.raum} data-hell={STUFEN[n].hell || undefined} data-laeuft={(da && !hand) || undefined} style={{ "--n": N, "--dauer": `${DAUER}s` } as CSSProperties} aria-label={t("site.nav.funktionen")}
      onPointerDown={(e) => { wisch.current = [e.clientX, e.clientY]; }}
      onPointerUp={(e) => { const w = wisch.current; wisch.current = null; if (!w) return; const dx = e.clientX - w[0]; if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(e.clientY - w[1]) * 1.4) zu(n + (dx < 0 ? 1 : -1)); }}>
      {STUFEN.map((x, k) => <span key={x.k} className={s.licht} data-an={k === n || undefined} style={{ "--bild": `url(/media/gemalt/${x.bild}.webp)` } as CSSProperties} aria-hidden />)}
      <div className={s.links}>
        <p className={s.uhr} aria-hidden><Ziffer z={st[0]} /><Ziffer z={st[1]} /><em>:</em><Ziffer z={mi[0]} /><Ziffer z={mi[1]} /></p>
        <div className={s.texte}>{STUFEN.map((x, k) => <div key={x.k} data-an={k === n || undefined} data-vorbei={k < n || undefined}><h3>{t(`site.fs.${x.k}`)}</h3><p>{t(`site.fs.${x.k}.p`)}</p></div>)}</div>
      </div>
      <div className={s.szenen} aria-hidden>{STUFEN.map((x, k) => <div key={x.k} data-an={(da && k === n) || undefined} data-vorbei={k < n || undefined}>{x.szene}</div>)}</div>
      <div className={s.leiste}>{STUFEN.map((x, k) => <button key={x.k} type="button" aria-current={k === n ? "step" : undefined} data-voll={k < n || undefined} aria-label={`${x.zeit} ${t(`site.fs.${x.k}`)}`} onClick={() => zu(k)}><i><u onAnimationEnd={() => setN((k + 1) % N)} /></i><span>{x.zeit}</span></button>)}</div>
    </section>
  );
}
