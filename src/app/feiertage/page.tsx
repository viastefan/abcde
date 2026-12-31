import type { Metadata } from "next";
import { COUNTRIES, STATES } from "@/lib/region";
import { holidayTable } from "@/lib/wissen";
import { Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Feiertage from "@/components/neu/Feiertage";
import SeitenLd from "@/components/site/SeitenLd";

export const metadata: Metadata = {
  title: "Feiertage 2027 in Deutschland, Österreich und der Schweiz | Stundello",
  description: "Alle gesetzlichen Feiertage 2027 nach Bundesland und Kanton auf einen Blick.",
  alternates: { canonical: "/feiertage" },
};
const YEAR = 2027;

/** Feiertage im neuen Stil (31.12.2026): je Land alle Tage als Kalenderblätter, auf Wunsch nur das eigene Bundesland oder der eigene Kanton. */
export default function FeiertagePage() {
  return (
    <Seite>
      <SeitenLd pfad="/feiertage" name="Feiertage" />
      <Kopf h1={`Feiertage ${YEAR}.`} satz="Nach Bundesland und Kanton, so wie Stundello sie im Dienstplan führt." mehr={COUNTRIES.map((c) => <a key={c.id} href={`#${c.id.toLowerCase()}`} className={s.zweite}>{c.name}</a>)} />
      {COUNTRIES.map((c, i) => <Teil key={c.id} id={c.id.toLowerCase()} h={c.name} grau={i % 2 === 0}><Feiertage tage={holidayTable(c.id, YEAR)} orte={STATES[c.id].map(([, n]) => n)} wort={c.stateWord} /></Teil>)}
      <Teil id="abweichungen" h="Abweichungen vor Ort" p="Einzelne Gemeinden und Bezirke weichen ab, zum Beispiel beim Augsburger Friedensfest und bei Mariä Himmelfahrt in Bayern. In Aargau, Freiburg und Solothurn gilt je nach Bezirk oder Gemeinde nur ein Teil der Tage.">
        <Mehr links={[["/register?von=feiertage", "Kostenlos starten"], ["/funktionen", "Funktionen ansehen"], ["/stundenzettel", "Stundenzettel Vorlage"]]} />
      </Teil>
    </Seite>
  );
}
