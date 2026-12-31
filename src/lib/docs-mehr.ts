/**
 * Ausbau der Hilfe-Artikel (Stefan, 26.12.2026: „die Docs sind viel zu kurz, wo sind die Grafiken, mach das wie die Blogs").
 * Je Artikel ein Bild, die Antworten in Kurzform, weitere Abschnitte und Fragen dazu. docs.ts hängt alles an den
 * Artikel an, damit Suche, Markdown und Lesezeit es mitzählen. Nur, was die App wirklich kann.
 */
import { MARKT_WEBSITE } from "./market-switch";

export interface DocMehr {
  /** App-Ansicht (/screens/… oder /media/funktionen/…-h.jpg) oder Foto. */
  bild: string;
  bildText: string;
  kurz: string[];
  blocks: { heading?: string; text?: string; list?: string[] }[];
  fragen: { q: string; a: string }[];
}

export const DOCS_MEHR: Record<string, DocMehr> = {
  "erste-schritte": {
    bild: "/photos/team-buero-neu.webp",
    bildText: "In wenigen Minuten steht der Betrieb, danach kommt das Team dazu.",
    kurz: ["Der Firmenname genügt für den Start.", "Objekte und Team kannst du jederzeit ergänzen.", "Ein Passwort brauchst du nicht, du meldest dich mit einem Code an."],
    blocks: [
      { heading: "Die richtige Reihenfolge", text: "Leg zuerst ein Objekt an, dann das Team, dann die erste Schicht. So hat jede Schicht gleich einen Ort, und dein Team sieht beim ersten Öffnen der App etwas Echtes statt leerer Seiten." },
      { heading: "Dein erstes Objekt", list: ["Name und Adresse eintragen, zum Beispiel „Praxis Dr. Sommer“.", "Den Umkreis festlegen, in dem ein Start als „am Objekt“ zählt.", "Räume und Aufgaben ergänzen. Das geht auch später, wenn die erste Schicht schon läuft."] },
      { heading: "Hast du schon eine Liste?", text: "Dann tipp nichts ab. Team, Objekte und Pläne aus einer Tabelle, einem Foto oder einer anderen App liest Stundello für dich ein. Wie das geht, steht unter „Von einer anderen App umziehen“." },
    ],
    fragen: [
      { q: "Kostet der Start etwas?", a: "Nein. Free ist kostenlos und läuft nicht ab. Du wechselst erst, wenn du mehr brauchst." },
      { q: "Kann ich mich erst umsehen?", a: "Ja. Auf der Anmeldeseite öffnet „Demo ansehen“ einen Betrieb mit Beispieldaten, ganz ohne Konto." },
      { q: "Muss mein Team die App installieren?", a: "Nein. Stundello läuft auch im Browser. Am Handy ist die App bequemer, zum Beispiel für Mitteilungen." },
    ],
  },
  "mit-code-beitreten": {
    bild: "/photos/team-handy.webp",
    bildText: "Der Code kommt von deiner Leitung, beitreten dauert eine Minute.",
    kurz: ["Der Code gehört zu genau einem Betrieb.", "Neu bei Stundello? Das Konto legst du unterwegs mit an.", "Mit einem Einladungs-Link brauchst du keinen Betriebs-Code."],
    blocks: [
      { heading: "Was deine Leitung danach sieht", text: "Dein Name erscheint im Team, und du kannst eingeteilt werden. Deine Leitung sieht deine Arbeitszeiten in diesem Betrieb." },
      { heading: "Für die Leitung: so kommt der Code zum Team", list: ["In der App „Team“ öffnen und „Mitarbeiter einladen“ wählen.", "Den Link verschicken, zum Beispiel per WhatsApp, oder den Code vorlesen.", "Alternativ eine Einladung per E-Mail senden. Darin steht ein eigener 6-stelliger Code."] },
    ],
    fragen: [
      { q: "Ich arbeite in zwei Betrieben. Geht das?", a: "Ja. Du trittst mit dem zweiten Code zusätzlich bei und wechselst in der App zwischen den Betrieben." },
      { q: "Die Einladungs-Mail ist nicht da.", a: "Schau im Spam-Ordner nach. Fehlt sie auch dort, bitte deine Leitung, die Adresse zu prüfen und die Einladung noch einmal zu senden." },
    ],
  },
  "schicht-starten": {
    bild: "/screens/heute.png",
    bildText: "Der nächste Einsatz steht oben, darunter startest du die Schicht.",
    kurz: ["Starten, Pause, Beenden: drei Klicks.", "Ort und Aufgaben kommen aus dem Plan.", "Ohne Netz läuft die Schicht trotzdem weiter."],
    blocks: [
      { heading: "Wenn der Ort nicht stimmt", text: "Bist du heute woanders als geplant, wähl vor dem Start „Ort ändern“ und such das Objekt aus. Die Zeit läuft dann auf den richtigen Ort, und die Abrechnung passt." },
      { heading: "Pause und Fahrzeit", list: ["„Pause“ hält die Arbeitszeit an, „Weiter“ setzt sie fort.", "Fahrzeit zwischen zwei Objekten wird getrennt erfasst und steht so auch im Stundenzettel.", "Vergisst du die Pause, trägst du sie nach. Die Leitung sieht den Nachtrag."] },
      { heading: "Du kannst nicht kommen?", text: "Öffne die Schicht und wähl aus: krank melden, eine Frage stellen, absagen oder eine neue Zeit vorschlagen. Deine Leitung bekommt sofort Bescheid. Bis sie entscheidet, gilt die Schicht." },
    ],
    fragen: [
      { q: "Ich habe vergessen zu starten.", a: "Trag die Zeit nach. Der Nachtrag geht zur Leitung und bleibt als Nachtrag erkennbar." },
      { q: "Läuft die Schicht weiter, wenn ich die App schließe?", a: "Ja. Es zählt der Zeitpunkt des Starts, nicht, ob die App offen ist." },
    ],
  },
  standort: {
    bild: "/media/funktionen/objekte-h.jpg",
    bildText: "Alle Einsatzorte mit Adresse, Team und Stunden.",
    kurz: ["Der Standort wird beim Start geprüft, nicht den ganzen Tag.", "Die Erlaubnis gibst du selbst, am Gerät.", "Eine Abweichung verhindert den Start nicht, sie steht nur dabei."],
    blocks: [
      { heading: "Den Umkreis gut wählen", text: "Für ein einzelnes Gebäude reicht ein kleiner Umkreis. Bei einem großen Gelände oder einer Tiefgarage nimm mehr, denn dort ist der Standort des Handys ungenauer. Lieber etwas zu groß als jeden Morgen eine unnötige Abweichung." },
      { heading: "Was am Objekt noch steht", list: ["Räume und Aufgaben, die dein Team abhakt.", "Ansprechpartner, Hinweise zum Zugang und Schlüssel.", "Wer dort arbeitet und wie viele Stunden im Monat zusammenkommen."] },
      { heading: "Datenschutz", text: "Stundello erstellt kein Bewegungsprofil. Live geteilt wird der Standort nur, wenn die Person es ausdrücklich will, und nur während der Schicht." },
    ],
    fragen: [
      { q: "Kann ich ohne Standort starten?", a: "Ja. Der Start wird dann ohne Ortsprüfung gespeichert, und das steht offen im Protokoll." },
      { q: "Wer sieht meinen Standort?", a: "Deine Leitung sieht, ob der Start am Objekt war. Live sieht dich nur jemand, wenn du das selbst freigibst." },
    ],
  },
  "was-ist-aven": {
    bild: "/media/mockups/ki-pruefen.webp",
    bildText: "Nello legt vor, du bestätigst.",
    kurz: ["Du sprichst oder schreibst in ganz normalen Sätzen.", "Nello liest nur die Daten deines Betriebs.", "Gespeichert wird erst nach deinem Ja."],
    blocks: [
      { heading: "So sprichst du mit Nello", list: ["„Wer putzt morgen früh die Praxis Dr. Sommer?“", "„Lena ist krank. Wer kann heute übernehmen?“", "„Mach die Stundenzettel für diesen Monat fertig.“", "„Schreib dem Team, dass morgen der Hintereingang zu ist.“"] },
      { heading: "Wo du Nello findest", text: "Am Rechner öffnest du Nello über das Plus oben rechts oder mit ⌘J. In der App steht Nello ebenfalls hinter dem Plus. In vielen Formularen füllt Nello die Felder aus einem Satz, zum Beispiel bei einer Abwesenheit oder einer Materialbestellung." },
      { heading: "Welche Rechte Nello hat", text: "Dieselben wie du. Eine Leitung kann mit Nello planen, ein Mitarbeiter bekommt Antworten zu den eigenen Schichten und Aufgaben. Bevor ein Sprachmodell genutzt wird, fragt Stundello um Erlaubnis." },
    ],
    fragen: [
      { q: "In welchem Tarif ist Nello dabei?", a: "Ab Plus. Ganze Wochen automatisch planen gehört zu Ultra." },
      { q: "Was, wenn Nello etwas falsch versteht?", a: "Dann änderst du den Vorschlag oder verwirfst ihn. Ohne Bestätigung passiert nichts." },
    ],
  },
  "plaene-mit-aven": {
    bild: "/media/mockups/ki-sagen.webp",
    bildText: "Ein Satz genügt, der Vorschlag steht direkt darunter.",
    kurz: ["Name, Tag, Uhrzeit und Ort in einem Satz.", "Fehlt etwas, fragt Nello nach.", "Nach „Bestätigen“ sieht das Team den Einsatz."],
    blocks: [
      { heading: "Gute Sätze zum Planen", list: ["„Plane Marco jeden Montag 6 bis 8 Uhr in die Praxis Dr. Sommer.“", "„Verschieb Kerstins Schicht am Donnerstag um eine Stunde.“", "„Lena und Marco am Samstag zusammen zur Grundreinigung ins Büro am Stadtpark.“"] },
      { heading: "Was Nello vorher prüft", text: "Ob die Person schon woanders eingeteilt ist, ob Urlaub oder eine Krankmeldung eingetragen ist und ob die Pausen passen. Findet Nello einen Konflikt, steht er im Vorschlag, bevor du bestätigst." },
      { heading: "Nachträglich ändern", text: "Jeder Einsatz lässt sich im Kalender öffnen und von Hand anpassen." },
    ],
    fragen: [
      { q: "Kann ich mehrere Schichten auf einmal ansagen?", a: "Ja. Nello legt sie als einzelne Vorschläge vor, und du bestätigst sie zusammen oder einzeln." },
      { q: "Geht das auch per Sprache?", a: "Ja. Über das Mikrofon im Eingabefeld sprichst du den Satz einfach ein." },
    ],
  },
  "von-anderer-app": {
    bild: "/photos/laptop-terrasse.webp",
    bildText: "Screenshots, Tabellen oder ein kopierter Text reichen aus.",
    kurz: ["Du musst nichts abtippen.", "Nello liest ab, du prüfst.", "Niemand wird eingeladen, bevor du es willst."],
    blocks: [
      { heading: "Gut vorbereitet in fünf Minuten", list: ["Mach Bildschirmfotos von der Teamliste, den Objekten und dem Plan der nächsten Wochen.", "Hast du einen Export als Excel oder CSV, nimm den. Er ist genauer als ein Foto.", "Leg die offenen Urlaube bereit, damit der neue Plan gleich stimmt."] },
      { heading: "Der beste Zeitpunkt", text: "Am einfachsten ist der Wechsel zum Monatsanfang. Dann liegt der alte Monat vollständig im alten System und der neue vollständig in Stundello, und dein Lohnbüro bekommt keine geteilten Listen." },
      { heading: "Wir helfen beim Umzug", text: "Im Wechsel-Check sehen wir uns gemeinsam an, was du hast und was sich übernehmen lässt. Das Gespräch dauert etwa 20 Minuten und ist kostenlos." },
    ],
    fragen: [
      { q: "Was passiert mit doppelten Einträgen?", a: "Stundello erkennt gleiche Namen und Adressen und fragt nach, ob es dieselbe Person oder dasselbe Objekt ist." },
      { q: "Kann ich den Import rückgängig machen?", a: "Ja. Ein Import lässt sich als Ganzes zurücknehmen." },
    ],
  },
  "import-quellen": {
    bild: "/media/buehne/team.webp",
    bildText: "Nach dem Umzug steht dein Team an einem Ort.",
    kurz: ["Dateien, Fotos und Kalender gehen sofort.", "Aus anderen Apps kommt ein Export.", "Vor dem Speichern siehst du alles in einer Liste."],
    blocks: [
      { heading: "So sieht eine gute Tabelle aus", text: "Eine Zeile je Person oder Objekt, die Überschriften in der ersten Zeile. Name und E-Mail reichen für das Team, Name und Adresse für die Objekte. Weitere Spalten wie Telefon oder Stundenlohn werden erkannt, wenn sie verständlich benannt sind." },
      { heading: "Fotos von Papierplänen", list: ["Von oben fotografieren, ohne Schatten.", "Lieber zwei Fotos als eines, auf dem die Schrift zu klein ist.", "Handschrift wird gelesen, prüf Namen und Uhrzeiten danach kurz."] },
    ],
    fragen: [
      { q: "Was wird übernommen?", a: "Nur, was du in der Liste bestätigst. Alles andere lässt du einfach weg." },
      { q: "Mein Programm steht nicht in der Liste.", a: "Schick einen Screenshot. Alles, was lesbar ist, kann Stundello ablesen." },
    ],
  },
  "aufgaben-rundgaenge": {
    bild: "/screens/aufgaben.png",
    bildText: "Aufgaben nach Objekt, jeder Bereich zum Abhaken.",
    kurz: ["Aufgaben hängen am Objekt und am Tag.", "Jeder Haken hat Namen und Uhrzeit.", "Aus dem Rundgang wird ein Bericht."],
    blocks: [
      { heading: "Aus dem Putzplan werden Aufgaben", text: "Leg je Objekt fest, was täglich, wöchentlich oder an festen Tagen zu tun ist. An jedem Einsatztag stehen dann genau die Aufgaben in der App, die dran sind. Niemand muss eine Liste aus dem Schrank holen." },
      { heading: "Wenn etwas nicht geht", text: "Ist ein Raum abgeschlossen oder fehlt Material, meldet dein Team das direkt an der Aufgabe, mit Foto und kurzer Notiz. Die Leitung sieht es sofort und kann reagieren, bevor der Kunde anruft." },
      { heading: "Ein guter Rundgang", list: ["Immer denselben Weg gehen, dann vergisst du keinen Raum.", "Ein Foto je Auffälligkeit, dazu ein Satz, was zu tun ist.", "Am Ende den Bericht prüfen und auf Wunsch an den Auftraggeber senden."] },
    ],
    fragen: [
      { q: "Kann der Auftraggeber selbst kontrollieren?", a: "Ja, mit der Kunden-Rolle ab Plus. Auftraggeber sehen nur ihre eigenen Objekte." },
      { q: "Muss ich Fotos machen?", a: "Beim Abhaken nicht. Beim Rundgang hilft ein Foto je Raum, weil der Bericht dann für sich spricht." },
    ],
  },
  stundenzettel: {
    bild: "/media/funktionen/zeiten-h.jpg",
    bildText: "Der Stundenzettel füllt sich mit jeder beendeten Schicht.",
    kurz: ["Kein Abtippen am Monatsende.", "Nachträge und Korrekturen bleiben sichtbar.", "Als PDF laden, senden und unterschreiben."],
    blocks: [
      { heading: "So schließt du den Monat ab", list: ["Offene Punkte klären: fehlende Enden, Nachträge, Abweichungen.", "Zeiten je Person freigeben.", "Stundenzettel laden oder senden und unterschreiben lassen.", "Den Lohn-Export für dein Lohnbüro erstellen."] },
      { heading: "Was im Stundenzettel steht", text: "Datum, Beginn, Ende, Pausen, Fahrzeit und die Summe je Tag und Monat. Wurde eine Zeit nachgetragen oder geändert, ist das erkennbar. So passt der Zettel auch dann, wenn jemand genauer hinsieht." },
      { heading: "Eine Korrektur anstoßen", text: "Stimmt etwas nicht, beantragt die Person eine Korrektur mit Grund. Die Leitung nimmt an oder lehnt ab. Der alte Wert verschwindet nicht, er bleibt im Protokoll." },
    ],
    fragen: [
      { q: "Kann mein Team den eigenen Stundenzettel sehen?", a: "Ja, jederzeit in der App. Das spart Rückfragen am Monatsende." },
      { q: "Gibt es eine Vorlage ohne Konto?", a: "Ja. Auf der Seite „Stundenzettel“ füllst du ein Blatt im Browser aus und druckst es." },
    ],
  },
  verfuegbarkeiten: {
    bild: "/screens/kalender.png",
    bildText: "Wer kann wann? Die Planung rechnet damit.",
    kurz: ["Jede Person pflegt ihre Zeiten selbst.", "Einzelne Tage sperrst du mit einem Klick.", "Urlaub läuft getrennt über Abwesenheiten."],
    blocks: [
      { heading: "Verfügbarkeit oder Urlaub?", text: "Verfügbarkeit heißt: An diesen Tagen und Zeiten kann ich grundsätzlich arbeiten. Urlaub ist ein Antrag, den die Leitung genehmigt und der auf dein Urlaubskonto geht. Trag freie Tage, die bezahlt werden sollen, deshalb immer als Urlaub ein." },
      { heading: "So hilft es der Planung", list: ["Beim Einteilen siehst du sofort, wer kann.", "Nello schlägt nur Personen vor, die verfügbar sind.", "Die Auto-Einteilung hält sich an das Pensum je Person."] },
    ],
    fragen: [
      { q: "Ab welchem Tarif gibt es Verfügbarkeiten?", a: "Ab Plus." },
      { q: "Ich habe meine Zeiten geändert, bin aber schon eingeteilt.", a: "Bestehende Einsätze bleiben gültig. Öffne die Schicht und schlag eine neue Zeit vor, deine Leitung entscheidet." },
    ],
  },
  "auto-einteilung": {
    bild: "/media/funktionen/plan-h.jpg",
    bildText: "Der Monatsplan nach der Auto-Einteilung.",
    kurz: ["Plant aus Bedarf und Verfügbarkeiten.", "Mit „Nur Vorschläge“ behältst du die Freigabe.", "Bleibt etwas offen, siehst du es."],
    blocks: [
      { heading: "Das braucht ein guter Plan", list: ["Objekte mit festen Zeiten oder Bedarf, zum Beispiel montags bis freitags 6 bis 8 Uhr.", "Gepflegte Verfügbarkeiten im Team.", "Eingetragene Urlaube und Abwesenheiten."] },
      { heading: "Wenn niemand passt", text: "Dann bleibt der Platz offen und ist im Plan markiert. Stundello bucht niemanden, der nicht kann. Du entscheidest, ob du selbst jemanden fragst" + (MARKT_WEBSITE ? " oder einen Auftrag im Marktplatz einstellst." : ".") },
    ],
    fragen: [
      { q: "Kann ich erst mit einer Woche testen?", a: "Ja. Erstell zuerst nur Vorschläge für eine Woche und sieh dir an, wie Stundello plant." },
      { q: "Wie erfährt mein Team davon?", a: "Wer eingeteilt wird, bekommt eine Nachricht in der App." },
    ],
  },
  "ausfall-ersatz": {
    bild: "/photos/schicht-start-polo.webp",
    bildText: "Der Ersatz bekommt den Einsatz direkt aufs Handy.",
    kurz: ["Krank melden geht direkt in der Schicht.", "Ersatz kommt aus dem eigenen Team.", MARKT_WEBSITE ? "Findet sich niemand, kannst du die Reinigung als Auftrag vergeben." : "Findet sich niemand, siehst du den offenen Einsatz sofort."],
    blocks: [
      { heading: "Nach welchen Kriterien gesucht wird", list: ["Hat die Person an dem Tag Zeit und keinen anderen Einsatz?", "Passen die Kenntnisse der Person zum Objekt?", "Passt der Einsatz zum Pensum der Person?"] },
      { heading: "Was der Ersatz bekommt", text: "Ort, Zeit, Aufgaben und die Hinweise zum Objekt, zum Beispiel, wo der Schlüssel liegt. Es ist also kein Anruf mehr nötig, um den Einsatz zu erklären." },
    ],
    fragen: [
      { q: "Muss ich dem Ersatz vorher zustimmen?", a: "Das stellst du ein. Mit „Vorschlagen“ wartet Stundello auf dein Ja, mit „Automatisch“ wird direkt eingeteilt. Automatisch gehört zu Ultra." },
      { q: "Und wenn niemand aus dem Team kann?", a: "Dann bleibt der Einsatz offen und du siehst ihn sofort." + (MARKT_WEBSITE ? " Du kannst die Reinigung dann auch als einzelnen Auftrag im Marktplatz vergeben." : "") },
    ],
  },
  "marktplatz-auftraege": {
    bild: "/media/funktionen/markt-h.jpg",
    bildText: "Auftrag einstellen, Selbstständige aus der Nähe melden sich.",
    kurz: ["Für Betriebe, die einzelne Aufträge vergeben.", "Für Selbstständige, die Aufträge suchen.", "Bezahlt wird direkt, auf Rechnung."],
    blocks: [
      { heading: "Ein Auftrag, auf den sich jemand meldet", list: ["Nenn die Art der Reinigung und die ungefähre Fläche.", "Schreib dazu, ob Material und Maschinen vor Ort sind.", "Schreib, was am Ende fertig sein soll, und nenn einen Festpreis."] },
      { heading: "Dein Profil als selbstständige Kraft", text: "Ein Foto, ein kurzer Satz zu dir und die Arten der Reinigung, die du machst. Betriebe sehen dazu deine Bewertungen aus früheren Aufträgen." },
      { heading: "Der Marktplatz ist neu", text: "Er steht in der Beta. In manchen Regionen gibt es deshalb noch wenige Aufträge und Profile. Sag uns, was dir fehlt, wir bauen ihn weiter aus." },
    ],
    fragen: [
      { q: "Ist Stundello mein Auftraggeber?", a: "Nein. Der Vertrag entsteht zwischen dem Betrieb und dir. Stundello stellt nur die Plattform." },
      { q: "Wer sieht meine genaue Adresse?", a: "Nur, wer eine Zusage hat. Vorher steht dort nur der Ort." },
    ],
  },
  "team-rollen": {
    bild: "/screens/admin-heute.png",
    bildText: "Wer ist da, wer startet gleich, wer hat frei?",
    kurz: ["Leitung, Mitarbeiter und Auftraggeber sehen Verschiedenes.", "Die Leitung lässt sich übergeben.", "Interne Daten bleiben intern."],
    blocks: [
      { heading: "Wer sieht was?", list: ["Leitung: alle Objekte, Pläne, Zeiten, Löhne und Berichte.", "Mitarbeiter: eigene Schichten, Aufgaben, Stundenzettel und den Team-Chat.", "Auftraggeber: Kontrollen und Abnahmen der eigenen Objekte."] },
      { heading: "Jemand verlässt das Team", text: "Beende die Mitgliedschaft im Team. Der Zugang endet sofort. Die Arbeitszeiten bleiben im Betrieb, weil du sie aufbewahren musst." },
      { heading: "Die Leitung übergeben", text: "Unter „Einstellungen“ gibt es „Admin übergeben“. Damit überträgst du den Betrieb an eine andere Person, zum Beispiel vor einem längeren Urlaub oder beim Verkauf." },
    ],
    fragen: [
      { q: "Kostet die Leitung einen Platz?", a: "Nein. Berechnet wird, wer im Einsatz arbeitet. Inhaber, Disposition und eingeladene Kunden zählen nicht." },
      { q: "Kann es mehrere Leitungen geben?", a: "Ja. Mehrere Personen können planen und freigeben." },
    ],
  },
  berichte: {
    bild: "/photos/buero-kunde-1.jpg",
    bildText: "Ein sauberer Bericht spart die Rückfrage vom Kunden.",
    kurz: ["Der Bericht entsteht aus dem, was erledigt wurde.", "Du prüfst, bevor er rausgeht.", "Als PDF oder direkt per E-Mail."],
    blocks: [
      { heading: "Das steht im Bericht", list: ["Wann wer im Objekt war.", "Welche Aufgaben erledigt sind, mit Fotos.", "Auffälligkeiten aus dem Rundgang und was daraus wurde."] },
      { heading: "Für den Kunden schreiben", text: "Kunden interessiert, was gemacht wurde und was sie tun müssen. Lass interne Notizen weg und setz die offenen Punkte an den Anfang. Nello kann dir den Text kürzen." },
    ],
    fragen: [
      { q: "Geht der Bericht automatisch raus?", a: "Nein. Du siehst ihn vorher und sendest ihn selbst." },
      { q: "Sieht der Kunde die Löhne?", a: "Nein. Berichte enthalten keine Lohn- oder Vertragsdaten." },
    ],
  },
  "lohn-steuer": {
    bild: "/media/funktionen/rechnungen-h.jpg",
    bildText: "Zeiten, Verträge und Rechnungen an einem Ort.",
    kurz: ["Export als CSV oder PDF.", "Nur freigegebene Zeiten kommen hinein.", "Die Abrechnung macht dein Lohnbüro."],
    blocks: [
      { heading: "Vor dem Export prüfen", list: ["Sind alle Schichten beendet und freigegeben?", "Sind Urlaub und Krankheit eingetragen?", "Stimmen Stundenlohn und Zuschläge im Vertrag?"] },
      { heading: "Zuschläge", text: "Nacht-, Sonn- und Feiertagsstunden werden nach den Regeln deiner Firma getrennt ausgewiesen. Welche Zuschläge gelten, legst du fest. Ob sie zu deinem Tarifvertrag passen, prüft dein Lohnbüro." },
      { heading: "So klappt es mit dem Lohnbüro", text: "Schick beim ersten Mal einen Probe-Export und frag, ob die Spalten passen. Danach läuft es jeden Monat gleich." },
    ],
    fragen: [
      { q: "Kann ich den Export noch ändern?", a: "Ändere die Zeit in Stundello und erstell den Export neu. So passen Protokoll und Export immer zusammen." },
      { q: "Ist das eine Steuerberatung?", a: "Nein. Stundello bereitet Unterlagen vor. Steuerliche Fragen klärt dein Steuerberater." },
    ],
  },
  "claude-mcp": {
    bild: "/media/serie/desktop/konnektoren-poster.jpg",
    bildText: "Konnektoren verbinden deine KI mit deinem Betrieb.",
    kurz: ["Für Claude, ChatGPT und andere Programme mit MCP.", "Lesen sofort, ändern nur mit Bestätigung.", "Der Zugang lässt sich jederzeit trennen."],
    blocks: [
      { heading: "Was du deine KI fragen kannst", list: ["„Wer arbeitet diese Woche im Büro am Stadtpark?“", "„Fass die Berichte vom Montag zusammen.“", "„Leg das Objekt Treppenhaus Lindenstraße an.“ Das kommt als Vorschlag zurück, bis du bestätigst."] },
      { heading: "Sicher verbinden", text: "Der Zugang ist persönlich und hat deine Rechte. Gib ihn nicht weiter und erstell für jedes Programm einen eigenen. Verlierst du ein Gerät, trennst du den Zugang in den Einstellungen, alles andere läuft weiter." },
      { heading: "Brauche ich das überhaupt?", text: "Nein. Nello ist eingebaut und läuft ohne Konnektor. Der Anschluss lohnt sich, wenn du ohnehin täglich mit Claude oder ChatGPT arbeitest." },
    ],
    fragen: [
      { q: "Ab welchem Tarif gibt es Konnektoren?", a: "Ab Plus." },
      { q: "Welche Daten gehen an Claude?", a: "Nur, was du dort abfragst. Es gelten dann auch die Datenschutz-Regeln des Anbieters." },
    ],
  },
  "sicherheit-garantie": {
    bild: "/media/funktionen/zeiten.jpg?v=11",
    bildText: "Vom Eintrag bis zum Export bleibt alles nachvollziehbar.",
    kurz: ["Einträge lassen sich nicht heimlich ändern.", "Daten liegen in Frankfurt.", "Deine Unterlagen kannst du jederzeit laden."],
    blocks: [
      { heading: "So funktioniert das Protokoll", text: "Jeder Eintrag enthält einen Prüfwert des vorherigen. Würde jemand einen alten Eintrag verändern, passte die ganze Kette danach nicht mehr. Deshalb ist eine Korrektur bei Stundello immer ein neuer Eintrag, nie ein überschriebener." },
      { heading: "Was du selbst tun kannst", list: ["Eigene Zugänge für alle, nie ein gemeinsames Konto.", "Geräte unter „Geräte & Sitzungen“ prüfen und alte abmelden.", "Zugänge beenden, sobald jemand das Team verlässt."] },
      { heading: "Wo deine Daten liegen", text: "Welche Daten wo liegen und wer sie verarbeitet, steht im Einzelnen auf der Seite „Wo deine Daten liegen“." },
    ],
    fragen: [
      { q: "Kann Stundello meine Zeiten ändern?", a: "Nicht unbemerkt. Eine Änderung an alten Einträgen fällt durch die Prüfwerte auf." },
      { q: "Bekomme ich meine Daten, wenn ich kündige?", a: "Ja. Stundenzettel, Lohnzettel und Protokolle lädst du jederzeit als PDF." },
    ],
  },
  preise: {
    bild: "/photos/team-eingang.webp",
    bildText: "Berechnet wird nur, wer im Einsatz arbeitet.",
    kurz: ["Free ist kostenlos und bleibt es.", "Plus und Ultra je Mitarbeiter im Monat.", "Inhaber, Disposition und Kunden zählen nicht."],
    blocks: [
      { heading: "Welcher Tarif passt?", list: ["Free: Du willst Zeiten, Aufgaben und Stundenzettel sauber haben.", "Plus: Dein Team wächst, du planst mit Nello und lädst Auftraggeber ein.", "Ultra: Der Plan soll sich selbst schreiben, auch wenn jemand ausfällt."] },
      { heading: "Wechseln", text: "Den Tarif änderst du in den Einstellungen unter „Tarif“. Deine Daten bleiben dabei erhalten. Bei jährlicher Zahlung zahlst du 10 statt 12 Monate." },
    ],
    fragen: [
      { q: "Wo stehen die genauen Beträge?", a: "Auf der Seite „Preise“. Dort rechnest du mit deiner Teamgröße, inklusive Mindestpreis. Die Einrichtung kostet nichts." },
      { q: "Ist Free wirklich kostenlos?", a: "Ja, ohne Ablauf und ohne Kündigung." },
    ],
  },
  "standort-nicht-erkannt": {
    bild: "/media/buehne/objekte.webp",
    bildText: "Adresse und Umkreis stehen am Objekt.",
    kurz: ["Erst die Erlaubnis am Gerät prüfen.", "Im Keller ist der Standort oft ungenau.", "Du kannst trotzdem starten."],
    blocks: [
      { heading: "iPhone", list: ["Einstellungen öffnen, dann Apps und Stundello.", "„Standort“ auf „Beim Verwenden der App“ stellen.", "„Genauer Standort“ einschalten."] },
      { heading: "Android", list: ["Einstellungen, dann Apps und Stundello.", "Berechtigungen, dann „Standort“ erlauben.", "„Genauen Standort verwenden“ einschalten."] },
      { heading: "Im Browser", text: "Klick auf das Symbol links neben der Adresse und erlaube den Standort für www.stundello.de. Lade die Seite danach neu." },
    ],
    fragen: [
      { q: "Der Standort springt hin und her.", a: "Geh kurz ans Fenster oder vor die Tür und starte dort. Zwischen hohen Häusern und in Kellern ist die Ortung ungenauer." },
      { q: "Bekomme ich Ärger bei einer Abweichung?", a: "Eine Abweichung ist ein Hinweis, keine Bewertung. Sprich mit deiner Leitung, oft ist nur der Umkreis zu klein." },
    ],
  },
  "schicht-ohne-netz": {
    bild: "/photos/schicht-start-mann.webp",
    bildText: "Starten geht auch ohne Empfang.",
    kurz: ["Start und Ende werden am Gerät gemerkt.", "Es zählt die echte Uhrzeit.", "Übertragen wird, sobald wieder Netz da ist."],
    blocks: [
      { heading: "Darauf solltest du achten", list: ["Lösch die App nicht, solange noch etwas nicht übertragen ist.", "Öffne sie kurz, wenn du wieder Empfang hast.", "Prüf am Abend, ob deine Schicht im Stundenzettel steht."] },
      { heading: "Was ohne Netz nicht geht", text: "Nello, der Chat und neue Pläne brauchen eine Verbindung. Aufgaben, die schon geladen sind, bleiben sichtbar." },
    ],
    fragen: [
      { q: "Wird die Uhrzeit vom Handy genommen?", a: "Ja, der Zeitpunkt am Gerät. Dass der Start erst später übertragen wurde, ist im Protokoll erkennbar." },
      { q: "Mein Akku war leer.", a: "Trag das Ende nach. Der Nachtrag geht zur Leitung." },
    ],
  },
  "konto-loeschen": {
    bild: "/photos/buero-raum-1.jpg",
    bildText: "Löschen kannst du selbst, ohne zu fragen.",
    kurz: ["Direkt in der App oder per E-Mail.", "Lade vorher, was du behalten willst.", "Arbeitszeiten bleiben beim Betrieb, solange das Gesetz es verlangt."],
    blocks: [
      { heading: "Vorher erledigen", list: ["Eigene Stundenzettel als PDF laden.", "Als einzige Leitung: den Betrieb übergeben, wenn er weiterlaufen soll.", "Einen laufenden Tarif kündigen."] },
      { heading: "Nur den Betrieb verlassen?", text: "Dafür musst du dein Konto nicht löschen. Bitte deine Leitung, deine Mitgliedschaft zu beenden. Dein Konto bleibt, und du kannst einem anderen Betrieb beitreten." },
    ],
    fragen: [
      { q: "Kann ich das rückgängig machen?", a: "Nein. Ist das Konto gelöscht, lässt es sich nicht wiederherstellen. Du kannst dich aber neu anmelden." },
      { q: "Wie lange dauert es per E-Mail?", a: "Höchstens 30 Tage. Du bekommst eine Bestätigung, wenn alles gelöscht ist." },
    ],
  },
};
