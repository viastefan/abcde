import type { Metadata } from "next";
import { PROVIDER } from "@/lib/anbieter";
import { BRAND } from "@/lib/brand";
import { Karten, Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import SeitenLd from "@/components/site/SeitenLd";

export const metadata: Metadata = {
  title: `Konto löschen — ${BRAND.name}`,
  description: `So löschst du dein ${BRAND.name}-Konto und deine Daten, in der App oder per Nachricht.`,
  alternates: { canonical: "/konto-loeschen" },
  robots: { index: true, follow: true },
};

/**
 * Öffentliche Seite „Konto löschen" (13.12.2026): Google Play verlangt
 * einen Link, über den jede Person die Löschung ihres Kontos anstoßen
 * kann, auch ohne die App zu öffnen. Der Weg in der App bleibt der
 * schnellste; hier steht, was gelöscht wird und was bleiben muss.
 */

export default function KontoLoeschenPage() {
  return (
    <Seite schluss={false}>
      <SeitenLd pfad="/konto-loeschen" name="Konto löschen" />
      <Kopf h1="Konto löschen." satz={`Du kannst dein ${BRAND.name}-Konto jederzeit selbst löschen, in der App oder im Browser.`} tasten={[["/login", "Anmelden und löschen"]]} />
      <Teil h="Zwei Wege." hell="Beide kostenlos." grau>
        <Karten spalten={2} karten={[
          { z: "geraet", h: "Angemeldet", p: "Im Browser: Einstellungen, Datenschutz, „Konto löschen“. In der App: „Mehr“, dann „Konto löschen“. Gib zur Bestätigung deine E-Mail-Adresse ein." },
          { z: "formular", h: "Ohne Anmeldung", p: <>Kommst du nicht mehr in dein Konto, schreib von der E-Mail-Adresse deines Kontos an <a href={`mailto:${PROVIDER.email}`}>{PROVIDER.email}</a>. Wir löschen innerhalb von 30 Tagen und bestätigen es dir.</> },
        ]} />
      </Teil>
      <Teil h="Was danach passiert.">
        <Karten karten={[
          { z: "wischmop", h: "Was gelöscht wird", p: `Dein Konto mit Name und E-Mail-Adresse, deine Hinweise und Mitteilungen, deine Kundenverträge und, wenn du ${BRAND.name} ohne Firma nutzt, alle deine Arbeitszeiten samt Standorten. Weitere Daten, etwa Bilder und Dateien, löschen wir auf Anfrage.` },
          { z: "dokumente", h: "Was bleiben muss", p: "Arbeitest du für eine Firma, sind deine Arbeitszeiten, Abwesenheiten, Löhne und Verträge deren Unterlagen. Sie bleiben bei der Firma, solange das Gesetz es verlangt (nach dem Mindestlohngesetz zwei Jahre, für Steuer und Lohn länger). Nachrichten im Team-Chat bleiben für die anderen sichtbar." },
          { z: "schluessel", h: "Als Inhaber einer Firma", p: "Löschst du als Inhaber, löschen wir auch die Firma, innerhalb von 30 Tagen. Bis dahin kannst du das im Browser in den Einstellungen zurücknehmen. Arbeitszeiten deiner Mitarbeiter bleiben, solange das Gesetz es verlangt." },
        ]} />
        <Mehr links={[["/datenschutz", "Datenschutz"], ["/kontakt", "Kontakt"]]} />
      </Teil>
    </Seite>
  );
}
