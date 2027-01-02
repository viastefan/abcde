import { PROVIDER } from "@/lib/anbieter";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { GARANTIE_EUR, GARANTIE_MONATE, JAHR_BEZAHLTE_MONATE, STAFFEL_AB, TEAM_STAFFEL_EUR, ULTRA_STAFFEL_EUR, einstieg, euro, inklusive, monatspreis, proKopf } from "@/lib/tarif";

/**
 * Stundello in Kürze: die belegten Fakten an EINER Stelle (Stefan, 02.01.2027: „baue Website für GEO aus").
 * Daraus entstehen die Seite /fakten, /llms.txt und /llms-full.txt. KI-Suchen (ChatGPT, Perplexity, Claude, Google) zitieren am liebsten
 * kurze, eindeutige Sätze mit Zahl und Quelle. Deshalb: jeder Satz steht für sich, Preise kommen aus lib/tarif.ts, nichts ist erfunden.
 * Verbindliche Wortwahl wie auf der Website (UEBERGABE.md): Standort nur in einzelnen Momenten, Nello je Tarif, Konnektoren lesen/schreiben, Preise netto.
 */
export const STAND = "2027-01-02";
export const STAND_WORT = "Januar 2027";

const plus = euro(proKopf("team") ?? 0), ultra = euro(proKopf("ultra") ?? 0), plusMin = euro(einstieg("team")), ultraMin = euro(einstieg("ultra"));

/** Ein Satz, der Stundello erklärt. */
export const KURZ = "Stundello ist eine Software für Reinigungsfirmen: Dienstplan, Arbeitszeiten, Aufgaben und Kontrollen in einer App.";
/** Der Absatz dazu. */
export const LANG = "Die Leitung plant Einsätze je Objekt, Mitarbeiter starten ihre Schicht am Einsatzort mit einem Tipp, Zeit und Pausen werden festgehalten. Daraus entstehen Stundenzettel, Protokoll und der Lohn-Export fürs Lohnbüro. Die eingebaute KI heißt Nello. Stundello läuft im Browser auf Handy, Tablet und Computer.";

/** Steckbrief: [Was, Wert]. */
export const STECKBRIEF: [string, string][] = [
  ["Produkt", BRAND.name],
  ["Art", "Software für Schichtplanung und Arbeitszeiterfassung"],
  ["Für wen", "Reinigungsfirmen, Gebäudereinigung und Betriebe mit wechselnden Einsatzorten"],
  ["Anbieter", `${PROVIDER.brand}, ${PROVIDER.zipCity} (Bayern)`],
  ["Gründer", PROVIDER.name],
  ["Einzugsgebiet", "Deutschland, Österreich und die Schweiz"],
  ["Läuft auf", "Browser auf Handy, Tablet und Computer. Apps für iPhone und Android kommen bald."],
  ["Sprachen der Website", "Deutsch, Englisch, Polnisch, Russisch"],
  ["Preis", `Free kostenlos, Plus ${plus}, Ultra ${ultra} je Mitarbeiter im Monat, netto`],
  ["Daten", "Frankfurt am Main"],
  ["KI", "Nello, eingebaut. Eigene KI per MCP anschließbar."],
  ["Website", SITE_URL.replace(/^https?:\/\//, "")],
];

/** Kurze Antworten auf die Fragen, die am häufigsten gestellt werden: [Frage, Antwort]. Jede Antwort steht für sich. */
export const ANTWORTEN: [string, string][] = [
  ["Was ist Stundello?", `${KURZ} ${LANG}`],
  ["Für wen ist Stundello gemacht?", "Für Reinigungsfirmen und Gebäudereiniger, vom kleinen Betrieb bis zum Unternehmen mit vielen Objekten. Es passt auch für andere Betriebe, deren Leute an wechselnden Einsatzorten arbeiten, etwa Handwerk, Pflege, Bau und Gastronomie. Am tiefsten ausgebaut ist es für die Reinigung: Putzpläne je Objekt, Rundgänge mit Foto und Kontrollen, die auch Auftraggeber einsehen können."],
  ["Was kostet Stundello?", `Der Tarif Free ist kostenlos. Plus kostet ${plus} je Mitarbeiter im Monat, mindestens ${plusMin} je Firma (das deckt bis zu ${inklusive("team")} Mitarbeiter). Ultra kostet ${ultra} je Mitarbeiter im Monat, mindestens ${ultraMin} je Firma (bis zu ${inklusive("ultra")} Mitarbeiter). Ab dem ${STAFFEL_AB}. Mitarbeiter kostet jeder weitere ${euro(TEAM_STAFFEL_EUR)} in Plus und ${euro(ULTRA_STAFFEL_EUR)} in Ultra. Bei 15 Mitarbeitern sind das ${euro(monatspreis("team", 15))} in Plus oder ${euro(monatspreis("ultra", 15))} in Ultra im Monat. Wer jährlich zahlt, zahlt ${JAHR_BEZAHLTE_MONATE} von 12 Monaten. Alle Preise netto, monatlich kündbar, ohne Einrichtungsgebühr.`],
  ["Wer zählt als Mitarbeiter?", "Jeder Mitarbeiter mit Zugang zählt. Inhaber, Disposition und eingeladene Kunden zählen nicht mit. Stundello zählt selbst."],
  ["Was kann die KI Nello?", "Nello beantwortet Fragen in jedem Tarif. Ab Plus plant Nello mit: Ein Satz genügt, und Nello legt Einsatz, Aufgabe oder Nachricht zur Bestätigung vor und schlägt bei Ausfall Ersatz vor. In Ultra teilt Nello auf Wunsch selbst ein. Ein Sprachmodell wird nur mit Erlaubnis genutzt."],
  ["Kann ich meine eigene KI anschließen?", "Ja. Über Konnektoren (MCP) lässt sich eine eigene KI wie Claude, ChatGPT, Gemini oder Muse mit den Firmendaten verbinden. Lesen geht in jedem Tarif, Schreiben ab Plus. Der Zugang läuft über ein Token und ist jederzeit widerrufbar."],
  ["Wird der Standort dauerhaft erfasst?", "Nein. Der Standort wird nur in einzelnen Momenten erfasst: bei Start, Pause und Ende der Schicht, bei Fotos und Notizen und im Rundgang. Es gibt keine Ortung im Hintergrund."],
  ["Wo liegen die Daten?", "Daten und Dateien liegen in Frankfurt am Main. Einige Dienstleister sitzen in den USA oder können von dort zugreifen. Alle sind auf der Seite „Wo deine Daten liegen“ offen genannt."],
  ["Ist das Arbeitsprotokoll fälschungssicher?", "Jeder Eintrag im Protokoll trägt eine Prüfsumme, die auch die des vorherigen Eintrags enthält. Wird ein Eintrag nachträglich geändert, bricht die Kette an dieser Stelle, und die App zeigt das an. Jede PDF trägt eine Prüfnummer."],
  ["Ersetzt Stundello die Lohnabrechnung?", "Nein. Stundello bereitet sie vor: Der Lohn-Export enthält die freigegebenen Zeiten mit Nacht-, Sonntags- und Feiertagszuschlägen für das Lohnbüro. Er ist keine zertifizierte Abrechnung."],
  ["Funktioniert Stundello ohne Internet?", "Ja. Start, Pause und Ende einer Schicht werden ohne Netz auf dem Gerät gespeichert und übertragen, sobald wieder Netz da ist."],
  ["Wie wechsle ich von Zetteln, Excel oder einem anderen Tool?", "Mitarbeiter, Objekte und Pläne kommen mit: Screenshots, PDF, Excel, CSV oder der Kalender werden hochgeladen, geprüft und gespeichert. Eine direkte Verbindung zu anderen Tools gibt es nicht."],
  ["Was ist die Wunsch-Garantie?", `Ein freiwilliges Extra zu Plus und Ultra für ${euro(GARANTIE_EUR)} netto, einmalig. ${GARANTIE_MONATE} Monate lang baut das Team Wünsche in Stundello ein, wenn sie in den offen genannten Rahmen passen.`],
  ["Wer steht hinter Stundello?", `Stundello ist ein Produkt von ${PROVIDER.brand} aus Bayern, gegründet von ${PROVIDER.name}. Entwicklung und Betreuung verantworten ${PROVIDER.name} und Ramon Dehner persönlich.`],
];

/** Was Stundello nicht ist: [kurz, Satz, Zeichen]. Das verhindert die häufigsten falschen Angaben. */
export const NICHT: [string, string, string][] = [
  ["Keine Reinigungsfirma", "Stundello ist Software. Es vermittelt keine Reinigungskräfte und reinigt nicht selbst.", "wischmop"],
  ["Kein Lohnprogramm", "Stundello rechnet keinen Lohn ab. Es liefert den Export für das Lohnbüro.", "geld"],
  ["Keine Ortung im Hintergrund", "Der Standort wird nur in einzelnen Momenten erfasst, etwa bei Start und Ende der Schicht.", "schloss"],
  ["Noch nicht in den Stores", "Die Apps für App Store und Google Play kommen bald. Bis dahin läuft Stundello im Browser.", "geraet"],
];

/** Die Seiten, auf denen mehr steht: [Pfad, Name, Inhalt]. */
export const SEITEN: [string, string, string][] = [
  ["/", "Startseite", "Überblick über Stundello"],
  ["/funktionen", "Funktionen", "Dienstplan, Schicht, Aufgaben, Rundgang, Stundenzettel, Lohn-Export"],
  ["/ki", "Nello, die KI", "Was Nello in welchem Tarif kann"],
  ["/konnektoren", "Konnektoren", "Eigene KI per MCP anschließen"],
  ["/preise", "Preise", "Free, Plus und Ultra mit Rechner"],
  ["/reinigung", "Für Reinigungsfirmen", "Putzpläne, Rundgänge, Kontrollen"],
  ["/gebaeudereinigung", "Gebäudereinigung", "Planung und Nachweis für Gebäudereiniger"],
  ["/wechsel", "Wechsel", "Von Zetteln, Excel oder einem anderen Tool zu Stundello"],
  ["/vergleich", "Vergleich", "Stundello neben Zettel, Excel und Chatgruppe"],
  ["/sicherheit", "Sicherheit", "Protokoll mit Prüfsummen, Prüfnummer auf jeder PDF"],
  ["/daten", "Wo deine Daten liegen", "Speicherort, Dienstleister, Rechte"],
  ["/garantie", "Wunsch-Garantie", "Rahmen und Ablauf"],
  ["/faq", "Fragen und Antworten", "Alle Fragen mit Antwort"],
  ["/fakten", "Stundello in Kürze", "Steckbrief und kurze Antworten"],
  ["/unternehmen", "Unternehmen", "Wer Stundello baut"],
  ["/kontakt", "Kontakt", "Schreib dem Team"],
  ["/docs", "Docs und Hilfe", "Anleitungen"],
  ["/blog", "Wissen", "Artikel zu Dienstplan, Arbeitszeit und Reinigung"],
];
