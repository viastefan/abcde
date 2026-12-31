import type { CSSProperties } from "react";
import { getServerT } from "@/lib/i18n/server";
import Gesichter from "./Gesichter";
import KiWahl from "./KiWahl";
import { NelloBild, NelloDenkt } from "./NelloFigur";
import s from "./kasten.module.css";

/**
 * Die Bühne im großen Nello-Kasten (Stefan, 31.12.2026): links der Plan mit runden Profilbildern und Teams wie in der App, in der Mitte das Gespräch, rechts der Stundenzettel.
 * Der Zettel zählt erst die Stunden hoch, dann den Lohn, den sie wert sind (142,5 h zu 18,00 €, dem Beispiel aus dem Feld „Lohn"), und wird am Ende freigegeben. Alles CSS in einem Takt von zwölf Sekunden.
 */
const WORT: Record<string, { wahl: string; von: string; plan: string; verbunden: string }> = {
  de: { wahl: "Wer antwortet", von: "Von {ki}, aus deinem Plan", plan: "In Stundello eingebaut", verbunden: "Mit Stundello verbunden" },
  en: { wahl: "Who answers", von: "From {ki}, using your schedule", plan: "Built into Stundello", verbunden: "Connected to Stundello" },
  ru: { wahl: "Кто отвечает", von: "{ki}, по твоему плану", plan: "Встроен в Stundello", verbunden: "Подключено к Stundello" },
  pl: { wahl: "Kto odpowiada", von: "{ki}, z Twojego planu", plan: "Wbudowany w Stundello", verbunden: "Połączono ze Stundello" },
};
const PLAN: [string, string, string[], string?][] = [["06:00", "Praxis Dr. Sommer", ["Petra", "Lena"], "Lena"], ["08:00", "Büro am Stadtpark", ["Marco"]], ["14:00", "Kita Sonnenhof", ["Kerstin", "Jonas", "Amir"]], ["17:30", "Autohaus Isartal", ["Anna", "Marco"]]];
const TAGE = [7, 8, 6.5, 8, 7.5, 0, 0, 8, 7, 8, 6, 7.5, 0, 0, 8, 8, 7, 6.5, 8, 0, 0, 7, 8, 7.5, 0, 0, 0, 7, 0, 0, 0];
const Haken = () => <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>;
/** Ziffern auf Rollen, die an ihre Stelle laufen. */
const Rollen = ({ zahl }: { zahl: string }) => <>{[...zahl].map((z, i) => /\d/.test(z) ? <i key={i} className={s.rolle} style={{ "--z": Number(z), "--i": i } as CSSProperties}><u>{Array.from({ length: 10 }, (_, n) => <em key={n}>{n}</em>)}</u></i> : <span key={i}>{z === " " ? "\u00a0" : z}</span>)}</>;

export default async function NelloKasten() {
  const { t, lang } = await getServerT();
  return (
    <KiWahl frage={t("site.bt.a.q")} antwort={t("site.bt.a.a")} texte={WORT[lang] ?? WORT.de} bild={<NelloBild size={38} />} denkt={<NelloDenkt text={t("site.neu.schaut")} />}
      links={<div className={`${s.blatt} ${s.plan}`} aria-hidden>
        <header><b>{t("site.hb.plan")}</b><span>{t("site.neu.z.morgen")}</span></header>
        {PLAN.map(([z, o, wer, neu]) => <div key={z} data-neu={neu ? "" : undefined}><time>{z}</time><span><strong>{o}</strong><small>{wer.length > 2 ? `${t("site.neu.z.team")} ${wer[0]}` : wer.join(", ")}</small></span><Gesichter wer={wer} neu={neu} size={28} /></div>)}
      </div>}
      rechts={<div className={`${s.blatt} ${s.zettel}`} aria-hidden>
        <header><Gesichter wer={["Lena"]} size={34} /><span><b>Lena Beispiel</b><small>{t("site.av2.zettel")} · {t("site.neu.z.monat")}</small></span></header>
        <div className={s.stunden}><b><Rollen zahl="142,5" /><span>&nbsp;h</span></b><div>{TAGE.map((h, i) => <i key={i} style={{ "--h": h / 8, "--i": i } as CSSProperties} />)}</div></div>
        <div className={s.wert}><small>{t("site.neu.z.wert")}</small><b><Rollen zahl="2.565,00 €" /></b></div>
        <p className={s.stand}><span>{t("site.neu.z.offen")}</span><span><Haken />{t("site.neu.z.frei")}</span></p>
      </div>} />
  );
}
