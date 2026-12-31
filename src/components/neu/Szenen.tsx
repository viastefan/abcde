"use client";

import type { CSSProperties, ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import SchichtKarte from "./SchichtKarte";
import s from "./szenen.module.css";

/**
 * Kleine Szenen aus der App für die Unterseiten. Alle Maße in em, die Größe gibt die Umgebung vor. Eine Szene läuft los, sobald ein Elternteil data-an trägt.
 * Namen, Gesichter und Zahlen sind Beispiele. Gesichter: public/kugel (CREDITS.md dort).
 */
/* eslint-disable @next/next/no-img-element */
export const Haken = () => <svg className={s.haken} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path pathLength={1} d="M2.6 6.4l2.2 2.2 4.6-4.9" /></svg>;
export const Kopfbild = ({ n }: { n: string }) => <img className={s.kopf} src={`/kugel/${n}.webp`} alt="" loading="lazy" draggable={false} />;
export const i = (n: number) => ({ "--i": n }) as CSSProperties;
export const Blatt = ({ children, breit = 24 }: { children: ReactNode; breit?: number }) => <div className={s.blatt} style={{ width: `${breit}em` }}>{children}</div>;
export { s as szene };

const LEUTE = ["p07", "p04", "p20", "p11"];
/** Je Person fünf Tage: Uhrzeit oder frei. Der Montag passt zu den anderen Bildern des Arbeitstags (Lena um 11:30 noch da, Petra ab 13:00). */
const WOCHE = [["06–12", "06–10", "", "06–10", "06–10"], ["11–15", "", "11–15", "11–15", ""], ["13–16", "17–20", "17–20", "", "17–20"], ["06–09", "06–09", "06–09", "", "06–09"]];

/** Der Plan der Woche: die Einsätze ziehen sich nacheinander auf. */
export function Plan() {
  const { t, locale } = useT();
  const tag = (d: number) => new Date(Date.UTC(2026, 11, 28 + d)).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(".", "");
  return (
    <Blatt breit={26}>
      <header><b>{t("site.neu.sz.woche")}</b></header>
      <div className={s.woche}>
        <span />{[0, 1, 2, 3, 4].map((d) => <small key={d} data-heute={d === 0 || undefined}>{tag(d)}</small>)}
        {WOCHE.map((z, p) => [<Kopfbild key={p} n={LEUTE[p]} />, ...z.map((u, d) => <u key={`${p}${d}`} data-voll={u ? p : undefined} style={i(p + d * 1.4)}>{u}</u>)])}
      </div>
    </Blatt>
  );
}

export function Schicht() {
  const { t } = useT();
  return <div className={s.schicht}><SchichtKarte seit={t("site.neu.app.seit")} beenden={t("site.neu.app.beenden")} ok={t("site.schutz.g.ok")} start="06:02" /></div>;
}

/** Raum für Raum: das Foto legt sich ab, die Haken zeichnen sich. */
export function Rundgang() {
  const { t } = useT();
  return (
    <Blatt breit={22}>
      <div className={s.foto}><img src="/media/neu/app/raum-empfang.webp?v=2" alt="" loading="lazy" draggable={false} /><span><Haken />{t("site.neu.sz.foto")}</span></div>
      <div className={s.liste}>{[1, 2, 3].map((n) => <span key={n} style={i(n)}><b>{t(`site.neu.sz.raum${n}`)}</b><time>{["09:41", "09:52", "10:04"][n - 1]}</time><em><Haken /></em></span>)}</div>
    </Blatt>
  );
}

/** Wer gerade wo ist, auf der Karte. */
export function TeamLive() {
  const { t } = useT();
  return (
    <Blatt breit={26}>
      <div className={s.karte}><img src="/media/neu/karte.webp" alt="" loading="lazy" draggable={false} />{[["p07", 24, 34], ["p04", 62, 26], ["p20", 74, 68]].map(([k, x, y], n) => <span key={k} style={{ ...i(n), left: `${x}%`, top: `${y}%` }}><Kopfbild n={k as string} /></span>)}</div>
      <div className={s.liste}>
        {[["p07", "Lena Beispiel", "Praxis Dr. Sommer", "einsatz"], ["p04", "Marco Beispiel", "Büro am Stadtpark", "einsatz"], ["p20", "Petra Beispiel", "Kita Sonnenhof", "gleich"]].map(([k, name, ort, wie], n) => <span key={k} style={i(n + 1)}><Kopfbild n={k} /><span><b>{name}</b><small>{ort}</small></span><em data-wie={wie}>{t(`site.neu.sz.${wie}`)}</em></span>)}
      </div>
    </Blatt>
  );
}

/** Drei Objekte als Fächer. */
export function Objekte() {
  return <div className={s.facher}>{[["raum-buero", "Büro am Stadtpark", "34 h"], ["raum-praxis", "Praxis Dr. Sommer", "52 h"], ["raum-kita", "Kita Sonnenhof", "21 h"]].map(([b, name, std], n) => <div key={b} style={i(n - 1)}><img src={`/media/neu/app/${b}.webp`} alt="" loading="lazy" draggable={false} /><b>{name}</b><small>{std}</small></div>)}</div>;
}

/** Die Rechnung schreibt sich aus den Stunden. */
export function Rechnung() {
  const { t } = useT();
  return (
    <div className={s.papier}>
      <header><b>{t("site.neu.sz.rechnung")}</b><small>RE-2026-002</small></header>
      <p>Kita Sonnenhof</p>
      {[["site.neu.sz.unterhalt", "12 × 35,00 €", "420,00 €"]].map(([k, m, p], n) => <span key={k} style={i(n + 1)}><b>{t(k)}</b><small>{m}</small><time>{p}</time></span>)}
      <span style={i(2)}><b>{t("site.neu.sz.steuer")}</b><small>19 %</small><time>79,80 €</time></span>
      <strong style={i(3)}><span>{t("site.neu.sz.summe")}</span>499,80 €</strong>
      <em style={i(5)}><Haken />{t("site.neu.sz.gesendet")}</em>
    </div>
  );
}
