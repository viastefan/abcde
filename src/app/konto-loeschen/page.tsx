import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { Karten, Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import SeitenLd from "@/components/site/SeitenLd";
import Link from "next/link";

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
      <Kopf h1="Konto löschen." satz={`Du kannst dein ${BRAND.name}-Konto jederzeit selbst löschen. In der App für iPhone und Android und im Browser.`} tasten={[["/login", "Anmelden und löschen"]]} />
      <Teil h="Zwei Wege." hell="Beide kostenlos." grau>
        <Karten spalten={2} karten={[
          { z: "geraet", h: "In der App", p: "Öffne die Einstellungen, dann Datenschutz, dann „Konto löschen“. Gib zur Bestätigung deine E-Mail-Adresse ein." },
          { z: "formular", h: "Ohne Anmeldung", p: <>Kommst du nicht mehr in dein Konto, schreib uns von der Adresse, mit der du angemeldet bist. Die Adresse steht im <Link prefetch={false} href="/impressum">Impressum</Link>. Wir löschen innerhalb von 30 Tagen und bestätigen es dir.</> },
        ]} />
      </Teil>
      <Teil h="Was danach passiert.">
        <Karten karten={[
          { z: "wischmop", h: "Was gelöscht wird", p: `Dein Konto mit Name, E-Mail-Adresse und Profilbild, deine Hinweise und Mitteilungen, deine Verträge im Konto und, wenn du ${BRAND.name} ohne Firma nutzt, alle deine Arbeitszeiten samt Standorten.` },
          { z: "dokumente", h: "Was bleiben muss", p: "Arbeitest du für eine Firma, sind deine Arbeitszeiten deren Unterlagen. Sie bleiben bei der Firma, solange das Gesetz es verlangt (Mindestlohngesetz: zwei Jahre, steuerlich bis zu zehn Jahre), und werden danach gelöscht. Nachrichten im Team-Chat bleiben für die anderen sichtbar." },
          { z: "schluessel", h: "Als Inhaber einer Firma", p: "Löschst du als Inhaber, wird auch die Firma mit ihren Daten gelöscht. Wir erledigen das innerhalb von 30 Tagen. Bis dahin kannst du die Löschung in den Einstellungen zurücknehmen." },
        ]} />
        <Mehr links={[["/datenschutz", "Datenschutz"], ["/kontakt", "Kontakt"]]} />
      </Teil>
    </Seite>
  );
}
