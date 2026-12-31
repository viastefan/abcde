import type { CSSProperties } from "react";
import { getServerT } from "@/lib/i18n/server";
import Gesichter from "./Gesichter";
import { NelloBild, NelloDenkt } from "./NelloFigur";
import NelloSeide from "./NelloSeide";
import s from "./kasten.module.css";

/**
 * Die Bühne im großen Nello-Kasten (Stefan, 31.12.2026): links der Plan mit runden Profilbildern und Teams wie in der App, in der Mitte das Gespräch, rechts der Stundenzettel.
 * Der Zettel zählt erst die Stunden hoch, dann den Lohn, den sie wert sind (142,5 h zu 18,00 €, dem Beispiel aus dem Feld „Lohn"), und wird am Ende freigegeben. Alles CSS in einem Takt von zwölf Sekunden.
 */
const KI = ["/connectors/claude-glyph.png", "/connectors/chatgpt.svg", "/connectors/gemini.svg"];
const PLAN: [string, string, string[], string?][] = [["06:00", "Praxis Dr. Sommer", ["Petra", "Lena"], "Lena"], ["08:00", "Büro am Stadtpark", ["Marco"]], ["14:00", "Kita Sonnenhof", ["Kerstin", "Jonas", "Amir"]], ["17:30", "Autohaus Isartal", ["Anna", "Marco"]]];
const TAGE = [7, 8, 6.5, 8, 7.5, 0, 0, 8, 7, 8, 6, 7.5, 0, 0, 8, 8, 7, 6.5, 8, 0, 0, 7, 8, 7.5, 0, 0, 0, 7, 0, 0, 0];
const Haken = () => <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>;
/** Ziffern auf Rollen, die an ihre Stelle laufen. */
const Rollen = ({ zahl }: { zahl: string }) => <>{[...zahl].map((z, i) => /\d/.test(z) ? <i key={i} className={s.rolle} style={{ "--z": Number(z), "--i": i } as CSSProperties}><u>{Array.from({ length: 10 }, (_, n) => <em key={n}>{n}</em>)}</u></i> : <span key={i}>{z === " " ? "\u00a0" : z}</span>)}</>;

export default async function NelloKasten() {
  const { t } = await getServerT();
  return (
    <div className={s.buehne} aria-hidden>
      <div className={`${s.blatt} ${s.plan}`}>
        <header><b>{t("site.hb.plan")}</b><span>{t("site.neu.z.morgen")}</span></header>
        {PLAN.map(([z, o, wer, neu]) => <div key={z} data-neu={neu ? "" : undefined}><time>{z}</time><span><strong>{o}</strong><small>{wer.length > 2 ? `${t("site.neu.z.team")} ${wer[0]}` : wer.join(", ")}</small></span><Gesichter wer={wer} neu={neu} size={28} /></div>)}
      </div>
      <div className={s.mitte}>
        <div className={s.kis}>{KI.map((src) => <span key={src}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={src} alt="" width={20} height={20} /></span>)}</div>
        <div className={`${s.blatt} ${s.chat}`}>
          <header><NelloBild size={38} /><b>Nello</b><span className={s.stimme}><NelloSeide size={24} /></span></header>
          <p className={s.ich}>{t("site.bt.a.q")}</p>
          {/* Zweimal derselbe Verlauf: der erste hält unsichtbar die volle Höhe, im zweiten schiebt die Antwort die Zeile nach unten. So wächst das Feld am Handy nie und schneidet nichts ab. */}
          <div className={s.verlauf}>{[0, 1].map((i) => <div key={i} data-platz={!i || undefined}><span className={s.auf}><span><p>{t("site.bt.a.a")}</p></span></span><small>{i ? <NelloDenkt text={t("site.neu.schaut")} /> : "\u00a0"}</small></div>)}</div>
        </div>
      </div>
      <div className={`${s.blatt} ${s.zettel}`}>
        <header><Gesichter wer={["Lena"]} size={34} /><span><b>Lena Beispiel</b><small>{t("site.av2.zettel")} · {t("site.neu.z.monat")}</small></span></header>
        <div className={s.stunden}><b><Rollen zahl="142,5" /><span>&nbsp;h</span></b><div>{TAGE.map((h, i) => <i key={i} style={{ "--h": h / 8, "--i": i } as CSSProperties} />)}</div></div>
        <div className={s.wert}><small>{t("site.neu.z.wert")}</small><b><Rollen zahl="2.565,00 €" /></b></div>
        <p className={s.stand}><span>{t("site.av2.bereit")}</span><span><Haken />{t("site.neu.z.frei")}</span></p>
      </div>
    </div>
  );
}
