import type { Metadata } from "next";
import { Karten, Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import Zettel from "@/components/neu/Zettel";
import SeitenLd from "@/components/site/SeitenLd";

export const metadata: Metadata = {
  title: "Stundenzettel Vorlage kostenlos: drucken oder für Excel | Stundello",
  description: "Kostenlose Stundenzettel-Vorlage für Reinigung, Hausmeister und Pflege. Monat wählen, drucken, als PDF speichern oder für Excel laden. Ohne Anmeldung.",
  alternates: { canonical: "/stundenzettel" },
};

const SO = [
  { ico: "team", t: "Name und Objekt eintragen", d: "Beides steht danach oben auf dem Blatt." },
  { ico: "uhr", t: "Monat wählen", d: "Die Tage stimmen für jeden Monat, Wochenenden sind grau markiert." },
  { ico: "dokumente", t: "Drucken oder laden", d: "Ausdrucken, als PDF speichern oder die gleiche Tabelle für Excel laden." },
] as const;

/** Stundenzettel-Vorlage im neuen Stil (31.12.2026): ausfüllen und sofort das Blatt sehen, drucken oder für Excel laden. */
export default function StundenzettelPage() {
  return (
    <Seite>
      <SeitenLd pfad="/stundenzettel" name="Stundenzettel" />
      <Kopf h1="Stundenzettel Vorlage." grau="Kostenlos." satz="Name und Objekt eintragen, Monat wählen, ausdrucken oder als PDF speichern. Für Excel gibt es die gleiche Tabelle als Datei. Ohne Anmeldung."><Zettel /></Kopf>
      <Teil h="In drei Schritten." grau><Karten karten={SO.map((x) => ({ z: x.ico, h: x.t, p: x.d }))} /></Teil>
      <Teil h="Stundenzettel ohne Papier." hell="Mit Stundello." p="Jeder Mitarbeiter startet und beendet die Schicht per Handy, und der Stundenzettel entsteht von selbst. Arbeitgeber müssen Beginn, Ende und Dauer der Arbeitszeit aufzeichnen."><Mehr links={[["/register", "Kostenlos ausprobieren"], ["/funktionen", "Funktionen ansehen"], ["/feiertage", "Feiertage 2027"]]} /></Teil>
    </Seite>
  );
}
