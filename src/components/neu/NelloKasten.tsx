import { getServerT } from "@/lib/i18n/server";
import Gesichter from "./Gesichter";
import KiWahl from "./KiWahl";
import { NelloBild, NelloDenkt } from "./NelloFigur";
import s from "./kasten.module.css";

/**
 * Die Bühne im großen Nello-Kasten (Stefan, 31.12.2026): links der Plan mit runden Profilbildern und Teams wie in der App, rechts das Gespräch. Am Handy nur das Gespräch.
 * Der Stundenzettel saß bis 02.01.2027 als drittes Blatt daneben (Stefan: „das passt irgendwie nicht") und liegt jetzt als Karte „Lohn" im Abschnitt „Vom Plan bis zum Lohn" (NeuKarten). Alles CSS in einem Takt von zwölf Sekunden.
 */
const WORT: Record<string, { wahl: string; von: string; plan: string; verbunden: string }> = {
  de: { wahl: "Wer antwortet", von: "Von {ki}, aus deinem Plan", plan: "In Stundello eingebaut", verbunden: "Mit Stundello verbunden" },
  en: { wahl: "Who answers", von: "From {ki}, using your schedule", plan: "Built into Stundello", verbunden: "Connected to Stundello" },
  ru: { wahl: "Кто отвечает", von: "{ki}, по твоему плану", plan: "Встроен в Stundello", verbunden: "Подключено к Stundello" },
  pl: { wahl: "Kto odpowiada", von: "{ki}, z Twojego planu", plan: "Wbudowany w Stundello", verbunden: "Połączono ze Stundello" },
};
const PLAN: [string, string, string[], string?][] = [["06:00", "Praxis Dr. Sommer", ["Petra", "Lena"], "Lena"], ["08:00", "Büro am Stadtpark", ["Marco"]], ["14:00", "Kita Sonnenhof", ["Kerstin", "Jonas", "Amir"]], ["17:30", "Autohaus Isartal", ["Anna", "Marco"]]];
export default async function NelloKasten() {
  const { t, lang } = await getServerT();
  return (
    <KiWahl frage={t("site.bt.a.q")} antwort={t("site.bt.a.a")} texte={WORT[lang] ?? WORT.de} bild={<NelloBild size={38} />} denkt={<NelloDenkt text={t("site.neu.schaut")} />}
      links={<div className={`${s.blatt} ${s.plan}`} aria-hidden>
        <header><b>{t("site.hb.plan")}</b><span>{t("site.neu.z.morgen")}</span></header>
        {PLAN.map(([z, o, wer, neu]) => <div key={z} data-neu={neu ? "" : undefined}><time>{z}</time><span><strong>{o}</strong><small>{wer.length > 2 ? `${t("site.neu.z.team")} ${wer[0]}` : wer.join(", ")}</small></span><Gesichter wer={wer} neu={neu} size={28} /></div>)}
      </div>} />
  );
}
