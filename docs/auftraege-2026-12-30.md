# Stefans Aufträge vom 28.12. 15:14 bis 30.12. 00:41 (alle, in seinen Worten gekürzt)

Stand der Liste: 30.12.2026, 00:45. Wer etwas erledigt, setzt `[x]` davor und schreibt Datum und Commit dahinter. Nichts streichen.
Regel seit 29.12., 16:04: **nichts mehr über Vercel live stellen**, lokal bauen und Stefan Bilder zeigen. Vercel höchstens 20 € im Monat. Websites bleiben online.

## A. Sofort: Kosten und Fehler
- [ ] A1 Vercel: Warum 80 €? In den Griff kriegen, sperren, Grenze 20 €/Monat. Er hat erlaubt, Vercel zu steuern (29.12. 16:04).
  - Stand 30.12., 01:00: Der Konnektor zeigt weder Rechnung noch Verbrauch (404 und 403) und darf keine Projekt-Einstellung ändern (403). Nicht umgehen.
  - Belegt: 22.–29.12. 400 Deployments im Team, davon Stundello 175 Builds allein am 26.12. Auf `main` lagen 9.–26.12. rund 1.450 Commits, fast jeder hat gebaut. Ein Build kostet 2 bis 3 berechnete Minuten zu 0,014 $.
  - Belegt (docs/speicher-datenbank.md): ein offenes Fenster ohne Zuschauer kostete im Blob rund 8 Cent je Stunde. Seit 28.12. live behoben.
  - Offen: forma.si baut weiter bei jedem Push (zuletzt 29.12., 23:32, anderer Chat). 20 Projekte haben „On-Demand Concurrent Builds" an.
  - Stefan selbst in Vercel: Spend Management setzen, On-Demand Concurrent Builds aus, bei forma.si automatische Builds aus.
- [ ] A2 „Manchmal werd ich einfach aus der App geworfen" (29.12. 00:17).
  - 30.12., 04:30, Ursache gefunden: Seit 28.12., 15:53 antwortet in Vercel stundello.com selbst, www.stundello.de leitet (308) dorthin. Die Apps riefen weiter www.stundello.de. iPhone: das Anmelde-Cookie gehört zur alten Adresse, nach der Weiterleitung fehlt es, also abgemeldet; nach neuem Anmelden lag es unter stundello.com, beim nächsten Start suchte die App es wieder unter der alten Adresse. Android folgt Weiterleitungen gar nicht, dort ging seitdem nichts (darum scheitert auch der Gerätetest bei „Demo ansehen"). Behoben im Code: iPhone, Android und Mac-App rufen jetzt stundello.com, die Anmeldung zieht am iPhone einmal mit. Wirkt erst mit neu gebauter App. Nicht auf einem Gerät geprüft.
  - 30.12.: Zwei Abmeldungen am 28.12. waren gewollt (neuer Schlüssel 13:32, neue Datenbank 15:20, steht in der Übergabe). Dazu gehärtet: die Sitzung wird gezielt gelesen statt über eine Liste, ein fehlender Datensatz wird einmal nachgeprüft. Nicht live. Kommt es danach wieder vor: Uhrzeit nennen, dann im Server-Log nachsehen.
- [ ] A3 „Ich kriege hier keine Mails mehr" beim Code (28.12. 17:38). Im Bild steht die Adresse ohne r: dinbergerstefan8@…
  - 30.12. Ursache gefunden (Resend): Am 28.12., 17:37 ging der Code an die Adresse ohne r und kam als unzustellbar zurück. Alle Mails an die richtige Adresse sind angekommen. Offen: beim Tippen warnen, wenn die Adresse fast wie die zuletzt benutzte aussieht, und auf der Code-Seite sagen, wenn die Mail unzustellbar war.
- [x] A4 Standort stimmt nicht: steht am Parkplatz vom Injoy, App sagt 2,3 km (29.12. 22:11). Objekt hat nur „Altötting" als Adresse.
  - 30.12.: Die Ortsmitte ist kein Punkt mehr, iPhone misst frisch. Auf main, nicht live. Sein Objekt „Injoy" braucht einmal „Punkt hierher setzen".
- [ ] A5 Objekt-Suche findet „Injoy Altötting" nicht (28.12. 23:36). Ein Tipp auf den Standort füllt alles aus. Nello liest Angaben aus PDFs.
  - 30.12. teilweise: am Rechner füllt „Ich stehe am Objekt" Punkt und Adresse. Offen: dasselbe am iPhone und Android, Suche nach Firmennamen prüfen (Photon von hier nicht erreichbar), PDF auslesen.
- [ ] A6 Avatar erstellt, wird nicht angezeigt (29.12. 22:24, Karte „Stefan, Inhaber").
- [ ] A7 „Zustände" angetippt: plötzlich anderes Konto, anderer Name, nichts mehr klickbar (28.12. 23:39). Zustände besser erklären und zurücksetzen lassen, auch alles Modulare. Später: „Zustände sind schon geil."
- [x] A8 Schicht vom 31. lässt sich schon am 29. starten (29.12. 22:22).
  - 30.12.: Server lehnt ab (`not-today`), iPhone zeigt „Startet Do., 31. Dez." und fragt. Android zeigt nur den Satz des Servers. Nicht live.

- [ ] A9 **13 Millionen Anfragen bei Vercel, 85 € nachgezahlt** (30.12., 01:48): „warum fragt die App alle 5 Sekunden beim Server". Nichts mehr über Vercel bauen oder testen, höchstens 20 $ im Monat.
  - 30.12. gemessen (lokal): offenes, unbenutztes Fenster der Leitung 28 Anfragen je Minute. Geändert: `lib/active.ts` (höchstens alle 90 s, Ruhe nach 60 s ohne Berührung), iPhone „Heute" 60 statt 20 s, Android 5-Sekunden-Schleife mit wachsendem Abstand. Wirkt erst nach einem Live-Gang und neuen App-Fassungen.
  - Offen: ein gemeinsamer Abruf statt sechzehn einzelner, Push statt Nachfragen.

## B. Schichtstart am Ort (dreimal verlangt: 28.12. 15:14, 29.12. 16:04, 22:11)
- [x] B1 Schicht nur starten, wenn man am Objekt ist: Umkreis 1 km, am besten genau am Standort. Sonst lässt sie sich gar nicht einschalten.
  - 30.12.: `lib/startgate.ts`, Web, iPhone, Android. Nicht live, iPhone und Android nicht auf dem Gerät geprüft.
- [x] B2 Ist man zu weit weg: anzeigen und fragen, was los ist und warum man nicht vor Ort ist. Standort auswerten.
  - 30.12.: Blatt „Nicht am Objekt" mit fertigen Antworten, Freigabe durch die Leitung.
- [ ] B3 Neues, einfaches Blatt „Standort bei Schichten": aktuell zu viel und unübersichtlich (29.12. 14:33, 22:21).
  - 30.12.: iPhone neu (kein großes Bild mehr, Auswahl statt Absätze, Team und Umkreise klappen auf). Nicht auf dem Gerät geprüft. Offen: Android.
  - 30.12.: Web neu (eine Karte für mich, eine für die Firma, Rest klappt auf). Offen: iPhone und Android.
- [ ] B4 „Zeiten freigeben", „Lohn und Zeiten", „Team live" (Karte leer) schöner und passender (29.12. 22:19–22:21). Thema Stunden besser beleuchten (16:51).

## C. Schicht: Ende, Erinnerung, Nachgespräch (29.12. 00:15–00:17)
- [x] C1 10 Minuten vor geplantem Ende erinnern, jedes Mal mit einem passenden Spruch aus einer großen Sammlung. → gebaut 31.12. (Mitteilung zehn Minuten vor dem Ende, 14 Sätze, eigener Schalter).
- [ ] C2 Nach der Schicht jederzeit bewerten, mit Notizen und Auffälligkeiten. „Mit Nello besprechen": Nello kennt die Schicht schon und fragt nach.
- [ ] C3 Früher aufhören als geplant: Nello fragt nach, immer mit fertigen Antworten zum Antippen.
- [ ] C4 Fertig-Bildschirm ist langweilig. Die Kugel soll eingebettet sein, sich verformen und zum Haken werden. „Protokoll wird gesichert" hängt manchmal oder dauert zu lange.
- [ ] C5 Was sehen Admin und Mitglieder davon? Logik dafür einbauen.

## D. Nello
- [ ] D1 Mit Sprache steuern: Kugel antippen, „ich starte jetzt hier in …", daraus wird ein Chat mit Schicht-Karte, live gestartet, manchmal mit Rückfrage, immer mit Freigabe oder auf „automatisch" gestellt (28.12. 15:45).
- [ ] D2 Für jedes Konto eigenes Gedächtnis und Verlauf, alle Szenarien üben.
- [x] D3 Beim ersten Mal fragen „Darf Nello mitdenken?" direkt im Chat, nicht erst in den Einstellungen suchen lassen (29.12. 16:43). → steht im Code: die Karte „Darf Nello mitdenken?" kommt im Gespräch (`AvenConsentCard` in `AvenAsk`).
- [ ] D4 Fragt jemand, ob Claude oder Anthropic dahintersteckt: darauf keine Antwort. Antworten mit Karten und Bildern, Chat groß ausbauen (29.12. 16:44).
- [ ] D5 Putzmittel und Geräte von Nello ausfüllen lassen: schreiben, sprechen oder Foto (29.12. 22:13).
- [ ] D6 Nello erkennt aus der Eingabe Objekt, Aufgabe, Person und Dringlichkeit und schreibt es klar und verständlich auf. Aufgaben an Mitglieder zuteilen (29.12. 22:17).
- [ ] D7 Fokus-Regeln: wer macht was am besten, an welchen Tagen. Beispiel: Injoy Mo/Di Kursräume, Kerstin Mi/Do die WCs, andere Fr die Sauna (29.12. 23:18).
- [ ] D8 Konnektor: Text zum Kopieren, damit die fremde KI es gleich versteht. Man soll über den Konnektor in Stundello arbeiten können (29.12. 18:49, 18:51).
- [ ] D9 Nirgends „schifta" zeigen, auch nicht in den Werkzeug-Namen des Konnektors. Warum geht Gemini nicht? (29.12. 12:11)
  - 30.12.: Mögliche Ursache für Gemini: die Konnektor-Adresse zeigt auf www.stundello.de und wird weitergeleitet (siehe A2); ein POST übersteht das oft nicht. In Vercel muss NEXT_PUBLIC_APP_URL auf https://stundello.com stehen (Stefans Hand), danach neu verbinden. Nicht geprüft.
- [ ] D10 Nello-Eingabe im Plan zu breit und unscheinbar (12:14). Nello-Fenster am Rechner größer und breiter (12:15).

## E. iPhone (und Android gleich)
- [ ] E1 Zeichen in Karten (Pokal bei Punkte): oben rechts leicht herausragen lassen, nicht so in der Karte stehen (28.12. 15:35).
- [ ] E2 Konto neu anlegen wie im Instagram-Beispiel „Simply sliders" (große Schrift, Räder zum Drehen) mit unserer Logik (28.12. 17:16, instagram.com/p/DhIx9P6FAUU).
- [ ] E3 Alles anpinnbar und verschiebbar bei „Heute", eigenes UI bauen können (28.12. 17:37).
- [ ] E4 Code-Feld: keine grüne oder blaue Füllung, höchstens zart umrandet (28.12. 17:38, 29.12. 18:47).
- [ ] E5 „Wie arbeitest du?": Inhalt etwas höher. 3D-Bilder zu blau und nicht neuartig genug (28.12. 17:40).
- [ ] E6 Blatt „Injoy ist angelegt": besser animieren, besser setzen, Höhe nach Inhalt (28.12. 23:37).
- [ ] E7 Begrüßungs-Nachricht „Lege deine Firma und das erste Objekt an" ausblenden, sobald ein Objekt angelegt ist. Logik der ersten Nachrichten ausbauen (28.12. 23:38).
- [ ] E8 Im Dunkeln sind die Zeichen nicht schön dunkel eingebettet (29.12. 16:37).
- [ ] E9 Neu angelegte Objekte: „Neu angelegt" in die Karte, orange markiert, nur kurze Zeit (29.12. 16:46).
- [ ] E10 Blatt „Das steckt in Ultra" viel besser bauen (29.12. 18:31).
- [x] E11 Abwesenheiten: warum 20 Tage Urlaub? Ohne Eintrag „Keine Abwesenheit" zeigen, ausbauen (29.12. 18:41). → gebaut 31.12. („Keine Abwesenheit eingetragen.").
- [ ] E12 „An deine Leitung": Leitung mit Profil zeigen, bei mehreren auswählen. Vertrag beim Admin besser (29.12. 18:42).
- [x] E13 Beanstandungen: großer Knopf weg, das Plus reicht. Im Blatt Schreibfeld höher, Text darin kleiner. Knopf stand zuletzt oben (29.12. 18:43, 22:17). → gebaut 31.12. (große Taste weg, Unfall melden als ruhige Taste).
- [ ] E14 Marktplatz in Free immer ausblenden (29.12. 18:44).
- [ ] E15 Monatsplan: Zeiten in den Tagen zu eng (29.12. 18:45).
- [ ] E16 Tipp auf einen Tag im Kalender: Termin, Einsatz oder Abwesenheit anlegen (29.12. 22:18).
- [ ] E17 Marktplatz: Putzkraft legt eigenen Stundenlohn fest. Stundenlohn-Logik auch im Konto besser (29.12. 16:45).
- [ ] E18 Kündigen-Knopf in der App. Die 30 % gehen an Apple (29.12. 12:14).
- [ ] E19 Kunstvolle QR-Codes wie im Beispiel von designbysergio statt der normalen (29.12. 10:06).
- [ ] E20 Anmelden mit Google, Apple und Enjyn wie bei festag.app, dort im GitHub nachsehen (29.12. 12:09).

## F. Web-App am Rechner
- [ ] F1 Übersicht sieht „komplett verkackt skaliert" aus (Bilder 29.12. 12:07–12:09): Karte „Hol dein Team dazu" bricht, „Heute ist nichts geplant" bricht. Soll aussehen wie die Ansicht auf stundello.com/reinigung (12:20).
- [ ] F2 Pop-ups immer im Vordergrund, Hintergrund leicht abgedunkelt. Breiter, aufgebaut wie die Einstellungen von Claude: links Liste, rechts Inhalt (12:12).
- [ ] F3 „Erstes Objekt anlegen" am Rechner viel schöner. „Dann kann ich kein Objekt" (Satz bricht ab, vermutlich: kann keines anlegen).
- [ ] F4 Unterseiten einheitlicher: Wissen, Aufgaben, Zeiten, Nachrichten (gelesen zeigen, mehr Funktionen) (12:09–12:15).
- [ ] F5 Schnellzugriffe schöner, rechts in einer Karte wie früher. Oben Farbe hineinbringen (12:10, 12:11).
- [ ] F6 Tarif-Fenster größer und breiter. Plus nicht grau, sondern unser Blau (12:12).
- [ ] F7 Seitenleiste und Inhalt wie bei Patreon: schmale Leiste mit Zeichen, Inhalt als Karte mit Rand und runden Ecken. Chat auch so (13:57, Bilder).
- [ ] F8 Anmelden wie bei Patreon: links Formular mit Google, Apple, E-Mail, rechts Schaubild (13:52).
- [ ] F9 Wo ist der Marktplatz am Rechner? (12:48)

## G. Website
- [ ] G1 Oben drei Tasten nebeneinander: Kostenlos starten, Prompt kopieren, Zu Claude hinzufügen. „So funktioniert es" raus (13:25).
- [ ] G2 Hinweis-Band ganz oben wie bei Didit, gleiche Farbe und Schriftgröße (13:25).
- [ ] G3 Fuß genau wie bei patreon.com, passend zu uns. Kopf ruhiger, am Anfang nie eingefärbt (13:57).
- [ ] G4 Startseite: zu viele Kästen nach unten. Die 899 € dort erst einmal raus. Abschnitt „Gemacht für Menschen, die reinigen" besser, kleine Texte und Überschriften etwas dicker, weniger Laufweite.
- [ ] G5 Marktplatz-Grafiken zu kindisch. Ideen von patreon.com ansehen. Bento-Kästen wie bei Nello gefallen ihm. KI-Seite gut, ab und zu Rosa statt Blau als Hintergrund (13:58).
- [ ] G6 Preise-Seite oben passt noch nicht (12:17). Objekt-Karte im Handy-Bild: „2 Aufgaben" sieht schlecht aus (12:19).

## Erklärt, nicht zu bauen
- Passwörter sieht niemand, auch er nicht (28.12. erledigt, Betreiber-Bereich steht auf main, nicht live).

## H. Neu am 30.12., 01:48
- [ ] H1 Website „Unternehmen": Bilder von Stefan und Ramon wie bei Didit, ein großes Bild ohne Namen darin, die Namen stehen im Text daneben.
- [ ] H2 Startseite: Abschnitt wie bei PlanD „Für Ihre Branche gemacht" mit echten Bildern. Wir sind für Gebäudedienstleister da, mit Schwerpunkt Reinigung.
- [ ] H3 Nello-Kugel am Rechner unten rechts, fest und animiert.
- [ ] H4 Einheitliches Gesamtbild auf der ganzen Website nach den Schrift-Änderungen. Website und App von vorn bis hinten gleich, nirgends ein anderes Zeichen, seriöser, weniger kindlich, Richtung Patreon (auch Anmelden).
- [x] H5 Raum-Schild: Frage oben und Raum unten fetter, als Ausnahme (30.12.). PDF, Vorschau im Web und am iPhone. Kyrillische Raumnamen bleiben in der alten Stärke, die fette Schrift kennt sie nicht.


## I. Neu am 30.12., 02:44
- [x] I1 Nello-Kugel mehr 3D, Liquid Glass, moderner (02:44). iPhone und Android: Tiefe unten rechts, Lichtband innen am Rand, feine Kante, Glanzfenster oben links. Web hat das Glas seit 27.12. Nur als Standbild nachgerechnet, nicht auf einem Gerät gesehen.
- [x] I2 Große Karte am Objekt: oben rechts nur das X, „Mein Standort" unten rechts in derselben Glas-Taste (02:44). iPhone. Nicht auf einem Gerät gesehen.
- [x] I3 Gerät, „So geht es" sah schlecht aus (02:46): Nummern in kleinen blauen Kacheln, Text in normaler Stärke, Warnhinweis in einem Kasten mit 10 % Rot. iPhone. Nicht auf einem Gerät gesehen. Offen: dieselbe Ansicht in Web und Android angleichen.
- [ ] I4 Sicherheitshinweis vor jedem Sprung in den Browser (02:57), z. B. AGB und Datenschutz: „Du verlässt Stundello", Adresse, „Abbrechen" und „Weiter". iPhone fertig für alle Verweise der App (30.12.), nicht auf einem Gerät gesehen. Offen: Android (`Intents.openUrl`) und Mac-App.
- 30.12., 02:55: Vercel, alte Stände: Aufbewahrung für alle Projekte auf 1 Tag gestellt, mit Stefans Ja. stundello.com bleibt die Adresse (Stefan: „passt schon so"), keine Änderung an den Domains.
- [ ] I5 „Zeiten freigeben" besser darstellen und erklären, das Wischen bleibt (02:58). iPhone fertig (30.12.): zwei Sätze Erklärung mit den beiden Wisch-Richtungen über dem Stapel, Urteil der Prüfung als Kasten (passt: blau mit Haken, auffällig: warm mit Auge). Nicht auf einem Gerät gesehen. Offen: Web (`TimeApprovals.tsx`).
- [ ] I6 Vor jeder Zustimmung ein Pop-up mit der Logik der Sache (03:00), z. B. Urlaub genehmigen. iPhone: gemeinsamer Baustein `ApproveSheet` (wer, Fakten, „Das passiert danach", Tasten unten). Eingebaut bei Abwesenheit genehmigen und bei Absage/Verschieben eines Einsatzes; die Sätze beschreiben, was der Server wirklich tut. Offen: Zeiten „Trotzdem freigeben" und „Alle passenden", Marktplatz „Zusagen", Start-Freigabe, Web und Android. Nicht auf einem Gerät gesehen.
- [ ] I7 Kündigen in der App muss gehen (03:01). iPhone: Zeile „Plus/Ultra kündigen" in den Einstellungen, nur Inhaberin mit bezahltem Tarif, mit Pop-up; ruft denselben Weg wie das Web. Offen: Android, Zurücknehmen in der App. Nicht auf einem Gerät gesehen.
- [x] I8 Streifen „neue Chat-Nachrichten" auf Heute wegtippen (X) oder nach links wischen (03:02). iPhone. Kommt eine neue Nachricht dazu, steht er wieder da. Nicht auf einem Gerät gesehen.
- [ ] I9 Niemals zwei blaue Tasten auf einer Seite (03:04). Regel steht in AGENTS.md. Behoben: Gerät-Seite, Abwesenheiten „Wartet auf dich“. Offen: alle anderen Seiten auf iPhone, Android und Web durchsehen.
- [ ] I10 Kein Start als Buchstaben (03:05): jedes Konto ohne Bild bekommt einmal einen Avatar aus dem Namen (`lib/avatar/byname.ts`, Vornamen-Liste statt Sprachmodell, Hautton nie geraten), beim nächsten Speichern, also auch beim Anmelden. Lokal geprüft: Bildadresse antwortet. Die Beispiel-Firma hat schon Fotos. Offen: am Gerät ansehen.
- [x] I11 Einladen (03:05/03:06): Buchstaben im Kreis kleiner und leichter; nach dem Senden steht alles mittig, das Blatt wird niedrig (aus Team, Kalender und Objekt), der Haken ist klein, zeichnet sich und sitzt auf Glas. iPhone, nicht auf einem Gerät gesehen.
- [x] I12 Nello gab Krankheit/Unfall ungeprüft ans Sprachmodell (aus dem Konzept, im Code bestätigt): jetzt Prüfung vor dem Modell in `api/ai/ask`, eng gefasst (eigene Krankmeldung, eigener Unfall), auch im Verlauf. Offen: `api/ai/task`, Textanhänge, Test.
- [ ] I13 „Frage meinen Arbeitgeber, ob ich heute zur Schicht muss" verstand Nello nicht (03:09). Neue Regel: wird eine Chat-Nachricht an die Inhaberin, zum Bestätigen („Muss ich heute zur Schicht?"). Typen geprüft, nicht im Chat ausprobiert.
- [ ] I14 „Willkommen bei Hid" las sich wie der App-Name (03:08). Neu: „Du bist jetzt im Team von Hid", wer eingeladen hat, dass die Firma mit Stundello arbeitet, und das Objekt der Einladung. Offen: Einladungs-Mail mit Taste direkt zu Stundello/App-Download samt Hinweis.
- [ ] I15 „Stefan ist jetzt dabei" sah schlecht aus (03:11): statt großem Kreis und großem Haken zwei kleine Profile, die umeinander kreisen; kleinere Schrift, Objekt als blaue Marke. iPhone, nicht auf einem Gerät gesehen. Offen: Web `JoinOverlay.tsx`.
- [ ] I16 Konten www.mailsd@gmail.com und cfdtradesd@gmail.com auf Ultra (03:12): nicht gemacht. Geht ohne Bezahlung nur über `SCHIFTA_TARIF_FREI` in Vercel (Stefans Hand) plus Live-Gang, oder über den Betreiber-Bereich nach dem Live-Gang.
- [ ] I17 Jedes Profilbild lässt sich antippen und öffnet das Profil der Person (03:16). iPhone: zentral im Baustein `Avatar`, für alle aus der eigenen Firma außer mir selbst; aus beim Einladen-Ring und beim Beitritts-Bild. Offen: eigenes Bild überall ins eigene Profil, Web, Android. Nicht auf einem Gerät gesehen.

## J. Anstellung und Vertrag beim Einladen (30.12., 03:16)
Stefan: beim Einladen ein Hinweis, ob es Verträge gibt und wie die Person angestellt ist; Vertrag gleich mitschicken; die Reinigungskraft unterschreibt digital in ihrem Konto; die Leitung bekommt den Vertrag; rechtlich passend. Heute kann man die Einladung annehmen und sofort eine Schicht starten, ohne dass Lohn oder Anstellung feststehen.
Vorhanden: `lib/agreements.ts` (Vereinbarungen mit Unterschrift beider Seiten, Fingerbild, Prüfsumme, Verlauf, Hinweis „braucht Papier"), `lib/contracts.ts`, `api/employment`, `api/agreements`, am iPhone `AgreementsNative.swift` und „Passt das für dich?" in `ProtectionView.swift`.
- [ ] J1 Einladen bekommt einen zweiten Schritt „Anstellung": Art (Minijob, Teilzeit, Vollzeit, Werkstudent, selbstständig), Stunden je Woche, Stundenlohn, Beginn, befristet ja/nein. Wird an der Einladung gespeichert, niemals an ein Sprachmodell gegeben.
- [ ] J2 Vertrag mitschicken: Vorlage wählen oder eigenes PDF; füllt sich aus Schritt 1. Befristet: nur zum Ausdrucken mit Hinweis (Schriftform, § 14 Abs. 4 TzBfG), nicht in der App unterschreiben.
- [ ] J3 Nach dem Annehmen sieht die Person „Bevor es losgeht": Anstellung bestätigen, Vertrag lesen und mit dem Finger unterschreiben. Die Leitung bekommt eine Nachricht und das unterschriebene PDF; beides steht im Protokoll.
- [ ] J4 Schalter der Leitung „Start erst nach Unterschrift": dann lässt sich keine Schicht starten, bis J3 erledigt ist (Antwort 409 mit Grund, Blatt wie „Nicht am Objekt").
- [ ] J5 Texte von einem Anwalt bestätigen lassen (offen bei Stefan): Unterschrift in der App für unbefristete Verträge, Nachweisgesetz, Mindestlohn-Hinweis.
Reihenfolge: Server und Web lokal mit Prüfskript, dann iPhone, dann Android.
- [ ] J6 Dokumente (03:19): Vertrag nicht tippen müssen. Dokument mit der Kamera einscannen (mehrseitig, sauber zugeschnitten) oder PDF wählen, dann zum Unterschreiben schicken. „Mit KI schreiben“ wird Nebenweg. Auf dem Blatt „An deine Leitung“ nur eine blaue Taste.

## K. Neu am 30.12., 03:18–03:24
- [ ] K1 Website-Kopf: ein fließender Grund für Kopf und Bühne, Rosa dezent, unten unser Blau (03:18). `styles/site-ganz.css`, `.hero-fluss`. Lokal in Arbeit, nur hell.
- [x] K2 Leere Seiten: kein 3D-Zeichen mehr bei Aufgaben, Kalender, Chat, Schlüssel; eingebettet wie bei Dokumente. Nur Gebäude bleiben 3D (03:23). iPhone.
- [ ] K3 Alle 3D-Häuser und Grafiken besser machen (03:23).
- [ ] K4 Stundenzettel: Lohn gleich mitrechnen, Stundenlohn, brutto und netto; auch auf „Heute" und immer nach dem Beenden einer Schicht bei der Reinigungskraft (03:20). Netto braucht Steuerklasse und Abgaben: nur als Schätzung mit Hinweis, Lohndaten nie an ein Sprachmodell.
- [x] K5 Material bei der Reinigungskraft je Objekt zeigen: was dort ist (03:21). → steht im Code (geprüft 31.12.): das Schicht-Blatt zeigt am Objekt Putzmittel und Tücher (`OnSiteSection`).
- [ ] K6 Nur 1 Minute statt der 3-Stunden-Schicht gearbeitet: nachfragen, warum (03:22). Ist Punkt C „Früher fertig. Was war los?" im Plan.
- [x] K7 (siehe M49) Suche und Nello in einem Feld: im Suchfeld erscheint die Nello-Kugel; ein Tipp, und die Eingabe wirkt wie ein Gespräch mit Nello, mit Text, erledigt alles mit einem Klick (03:24).

## L. Neu am 30.12., 03:27–03:31
- [x] L1 Schicht-Blatt (Einsatz antippen): die Aufgaben fehlen. Alles, was zur Schicht gehört, muss drinstehen; „Klos" steht in der Vorschau, aber nicht im Blatt (03:27). Dazu K5 Material am Objekt. → steht im Code (geprüft 31.12.): das Schicht-Blatt hat die Karte „Aufgaben" (`tasksCard`), auch mit dem, was nur der Server kennt.
- [ ] L2 „Verdient"-Kennzeichen bei der Reinigungskraft besser, dezent, als Anreiz bei mehr (03:28).
- [ ] L3 Leitung: Wo gebe ich eine erledigte Schicht frei? Dort auch sehen und nachfragen können: Meldungen, zu früh beendet, Standort passte oder nicht, Zeit passte oder nicht. Eine klare Bestätigung von Nello je Schicht: „alles gepasst" oder was nicht (03:29).
- [ ] L4 Mit Nello über eine Schicht sprechen: was genau protokolliert ist, ob es Fehler oder Meldungen gab. Als fester Teil des Master-Prompts, sehr wichtig (03:29). Nur Protokoll-Daten, nie Krankheit oder Lohn.
- [ ] L5 Live sehen, wenn ein Einsatz beendet wurde, auch wenn jemand früher hinfährt und anfängt; mit Bestätigung der Leitung und der Logik dahinter (03:31).
- Beobachtet in seinen Bildern: Start 21,6 km vom Objekt war möglich und 1 Minute statt 3 Stunden ohne Nachfrage. Die Sperre „Start nur am Objekt" liegt auf main, ist aber nicht live.
- [ ] L6 Zu viel Text, unübersichtlich (03:36): Regel „Wenig Text“ in AGENTS.md. Gekürzt: Zeiten freigeben, Pop-up vor der Zustimmung. Offen: alle Bildschirme durchgehen, Schicht-Blatt, Beitritt, Heute.
- [ ] L7 Schreibfelder höher und mitwachsend, bei allen (03:37): Regel in AGENTS.md. Behoben: Material „Schreib, was fehlt“ am iPhone. Offen: alle einzeiligen Freitext-Felder auf iPhone, Web, Android durchgehen.
- [ ] L8 Protokolle moderner, PDF immer laden, verschicken, teilen über alle Kanäle, auch beim Stundenzettel (03:49). iPhone: Protokoll-Zeilen ruhiger, Teilen-Zeichen oben (PDF der gezeigten Einträge, am Gerät gesetzt); Stundenzettel „Diesen Monat teilen“; PDF-Kacheln lange drücken: Teilen. Offen: Protokoll-PDF vom Server, Web, Android, Seite weiter überarbeiten.
- [ ] L9 Standortfreigabe: viel zu viel Text; alle Blätter: Griff-Kopf minimal größer, mehr Abstand nach oben, auf allen Geräten (03:51). iPhone: alle Sätze im Standort-Blatt gekürzt; Griff 40×5, Streifen darunter 36 statt 28, für jedes Blatt. Offen: einzelne Seiten mit zu wenig Abstand oben, Web, Android.
- [ ] L10 Widget für Stundello, iPhone und Android (03:52). iPhone: Widget „Schicht" im vorhandenen Widget-Ziel, klein, mittel und Sperrbildschirm: laufende Zeit, sonst nächster Einsatz, sonst „Nichts geplant" mit „Schicht starten". Die Daten kommen über die App-Gruppe `group.de.stundello.app`; die gibt es nur im Store-Bau (bezahltes Apple-Konto), im Testbau zeigt das Widget nur „Stundello, Öffnen". Nicht gebaut geprüft, nicht auf einem Gerät gesehen. Offen: Android (Glance), Widget „Team heute" für die Leitung.
- [x] L11 Aufgabe anlegen: Taste blieb grau, wenn „Für wen“ fehlte, ohne Hinweis (03:56). Jetzt drückbar, sobald ein Titel steht; fehlt die Person, klappt „Für wen“ auf mit Hinweis. iPhone. Offen: Nello soll die Person mit ausfüllen oder gezielt fragen.
- 30.12., 03:58: Die Schnellzugriffe oben auf „Heute“ am Rechner (Rundgang, Nachtragen, Abwesenheiten, Material, Aufgaben, Alle anzeigen) gefallen Stefan so. Bleiben, wie sie sind; F5 (Schnellzugriff als Karte rechts) entfällt damit.
- [ ] L12 Rechner: aus dem Einsatz-Fenster im Plan kam man nicht zurück in den Tag; alle Fenster breiter und schöner (03:58). Web: Pfeil zurück im Plan, Fenster 520/680 px, Regel in AGENTS.md. Typen geprüft, noch nicht im Browser angesehen. Offen: andere Stellen mit Fenster-im-Fenster, „schöner“.

## M. Aufträge 30.12., 03:59 bis 05:01 (alle neu, Stand: offen, wenn nichts dabeisteht)

- [ ] M1 (03:59) Karte der Person: Beim Anmelden schickt oder unterschreibt die Reinigungskraft, was die Leitung verlangt (Vertrag usw.). Auf Papier übergeben geht auch: Foto davon. Alles sammelt sich an ihrer Karte mit QR-Code, als Nachweis. Auf der Website eine Unterseite, mit Code zugänglich (nach Support-Anfrage), jede Person findet dort nur ihre Daten, stark gesichert. Karte für Kraft und Leitung schlauer nutzen, ausbauen.
- [ ] M2 (04:00) Nachtragen am iPhone: Frage „Warum fehlt die Zeit?" mit den Antworten besser in das Nello-Feld darüber einbauen. Antworten geht nicht: „Das habe ich nicht verstanden".
- [ ] M3 (04:01) Vertrag schicken (Vorlage mit Lücken) weiterbauen. Verträge und alles, was zum Objekt gehört, immer am Objekt ablegen.
- [ ] M4 (04:02) Umsatz der Leitung: wie wird er bisher festgelegt? Logischer machen.
- [ ] M5 (04:03) Fragen: zweite Leitung einladen (zweiter Chef), als Leitung in die Sicht der Kraft wechseln, als Leitung selbst Schichten machen: Logik klären und bauen.
- [ ] M6 (04:05) Vertrag unterschreiben als Kraft einfacher: ein Tipp und ein Unterschrift-Feld.
- [ ] M7 (04:06) Widget ist leer und hässlich: je nach Konto mit Logik, aktuelle Schicht, sofort starten, echtes Logo.
- [ ] M8 (04:07) Dokumente: „Abgelehnt" in Rot.
- [ ] M9 (04:10) Regel: Steht man auf einer Unterseite von „Mehr", führt ein Tipp auf „Mehr" in der Leiste eine Ebene zurück. Gilt für alle Reiter.
- [ ] M10 (04:12) Schnellzugriff neu ordnen: Material, Melden (wird Beanstanden), Nachtragen, Plan, Abwesenheit usw.
- [ ] M11 (04:13) „Noch eine Schicht starten" weg, wenn nichts mehr geplant ist. Nur wer im Marktplatz angemeldet ist, sieht stattdessen „Neue Schicht suchen".
- [ ] M12 (04:14) Krank melden: Arztschein gleich mitscannen.
- [ ] M13 (04:14) Alle Bilder und Standorte der Objekte sind ungenau.
- [ ] M14 (04:16) Material: Verlauf Gemeldet, Bestellt, Ist da schöner animieren. Nach einem Tag „Ist da" in die Historie. Bei der Kraft schön animiert, wenn es da ist.
- [ ] M15 (04:19) Einladung im Browser: Seite moderner. Der Code 202739 aus der Einladungs-Mail wird als falsch abgelehnt, er will als Leitung zu Hid. Code-Felder: Ränder abgeschnitten.
- [ ] M16 (04:20) Sieht die Leitung, dass die Einladung angenommen wurde: oben im Blatt kreisen die Bilder des ganzen Teams, nicht nur zwei.
- [ ] M17 (04:21) Vertrag abgelehnt: neuen Vertrag direkt mit Nello bearbeiten und schicken.
- [ ] M18 (04:22) E-Mail-Feld: Vorschläge des iPhones zulassen (gespeicherte Adressen).
- [x] M19 (04:23) Erinnerungen: nichts abkürzen („Bevor sie be…", „30…"), lieber weniger Text, Erklärung per Tipp im Blatt. Manche standardmäßig aus. → steht im Code (geprüft 31.12.): Titel brechen um statt abzukürzen, die Erklärung steht per Tipp im Blatt, die Minuten-Wahl hat eine eigene Zeile.
- [ ] M20 (04:23) Auftraggeber kann auf die Einladung nicht antworten („Der Team-Chat läuft über deine Firma").
- [ ] M21 (04:25) Auftraggeber: im Browser angenommen, in der App „Noch keine Objekte". Einladung muss in der App noch einmal zum Betreten erscheinen, dann alles live einblenden. Auftraggeber-Sicht ausbauen.
- [ ] M22 (04:25) Profil und „So sehen dich andere" viel schöner. Dort steht „Teammitglied" statt der echten Rolle (Auftraggeber, Leitung, Position).
- [ ] M23 (04:26) Auftraggeber dürfen Nello voll nutzen, mit Konnektoren; Suche fehlt bei ihnen.
- [ ] M24 (04:27) Bei der Leitung ist der Auftraggeber nicht mit dem Objekt verknüpft. Leitung kann jederzeit Kräfte oder Auftraggeber zu einem bestehenden oder neuen Objekt hinzufügen, mit Einladung, und in deren App ist alles fertig eingerichtet.
- [ ] M25 (04:28) Blatt „Räume nach Priorität": Kopf ist grau und klein, sieht kaputt aus.
- [ ] M26 (04:29) E-Mails moderner, viel weniger Blau.
- [ ] M27 (04:31) Zeiten freigeben: Hinweise („2,3 km vom Objekt entfernt angefangen") kleiner, nicht fett, über die ganze Breite, markiert.
- [ ] M28 (04:31) Profil-Blatt beim Antippen: Inhalt klebt oben, darunter leer; Rolle fehlt.
- [ ] M29 (04:33) Schicht-Blatt im Plan sieht schlecht aus. Viele Blätter: Griff und Größe falsch.
- [ ] M30 (05:02) Einsatz planen am iPhone: Blatt eines Einsatzes zeigt „Diesen Einsatz gibt es nicht mehr“, kein Mensch, kein Objekt, keine Tasten. Planen insgesamt fehlerhaft.
- [ ] M31 (05:04) Heute bei der Leitung: zwischen der blauen Zeile „Startet Do. 31. Dez.“ und „Heute, 1 Min. gearbeitet“ klafft eine Lücke, sieht komisch aus.
- [ ] M32 (05:05) Einsatz ohne Objekt („Reinigung“, „Hi“): man sieht nicht, welches Objekt. Planen muss ein Objekt verlangen; Karte auf Heute zeigt das Objekt.
- [ ] M33 (05:06) Neues Objekt mit Nello groß ausbauen: im Chat, live animiert, Nello fragt alles ab (schreiben oder sprechen). Im Blatt steht „Leg eine Aufgabe“ abgeschnitten.
- Reihenfolge (05:04): zuerst alles von oben fertig machen, in der Reihenfolge, in der Stefan schreibt.
- Stand 05:10: gebaut und auf main (nicht live, nicht am Gerät geprüft): M32 Planen verlangt ein Objekt; M30 Einsatz-Blatt fragt dreimal still nach (Ursache am Server nicht gefunden); M11 freie Schicht nur für die Leitung; M15 Einladungsseite sagt, welcher Code gemeint ist. M2: Regel am Server versteht die Antworten im Test, in der App ungeklärt. Die zwei Agenten wurden um 05:05 von außen beendet; ihr Stand liegt ungeprüft auf ios-30 und web-30.
- [x] M34 (05:09) Karte im Profil: sechs Farbwelten (Himmel, Lagune, Flieder, Koralle, Wiese, Abend) zum Antippen unter der Karte; ohne Wahl bekommt jede Person eine aus dem Namen. Wahl bleibt auf dem Gerät. iPhone gebaut, nicht am Gerät gesehen. Offen: Wahl am Server speichern (damit andere sie sehen), Web, Android.
- [ ] M35 (05:09) Gestapelte Karten oben auf Heute: sind noch drin, erscheinen aber erst ab der vierten Meldung. Stefan fand den Stapel gut: schon ab zwei Meldungen stapeln?
- [ ] M36 (05:12) Schicht beenden hat noch das alte Design. Alles seit dem 28.12. zusammenführen und abarbeiten (Auftrag an ein Team aus 10 Agenten über Nacht, 05:11).
- [ ] M37 (05:17, Server-Teil gebaut: src/lib/offboard.ts, Vorschau und Plan-Aufräumen in api/company, Typen geprüft, nicht mit Daten getestet; Blätter in den Apps und rechtliche Bestätigung offen, siehe docs/recht-ende.md) Was passiert, wenn die Leitung ein Objekt kündigt, löscht oder aufgibt, Mitarbeiter umverteilt oder kündigt: im System groß ausarbeiten, auch rechtlich.

## Stand nach dem Team-Lauf (30.12., 05:40) – alles auf main, nichts live, iPhone nur auf Syntax geprüft
Berichte je Agent: `docs/team-2026-12-30/n1.md` … `n10.md`, Antworten zu M4/M5: `n7-antworten.md`, Ideen zur Karte: `n8-ideen.md`.
- Gebaut (Code da, Typen/Syntax geprüft, nicht am Gerät gesehen): M2, M3, M6, M8, M9, M10, M11, M12, M14, M15 (Optik), M16, M17, M18, M19, M20, M21, M23, M24, M25, M26, M27, M29, M30 (Blatt; Ursache am Server offen), M31, M34, M35, M36, K6, L1, L3, L4, L5, L7 (Web), L12, J1 (Server), J4, J6.
- Teilweise: M1 (Nachweise und /archiv mit Code gebaut; Hochladen-Oberfläche und Support-Knopf fehlen), M22/M28 (Rolle und Blatt; „Position" gibt es als Feld nicht), M32 (PlannedDayCard und Widget zeigen das Objekt noch nicht), M33 (Gespräch gebaut; „Leg eine Aufgabe" nicht gefunden), M7 (Widget gebaut; App-Gruppe im Testbau ungeklärt), K4 (brutto; Netto-Schätzung abgeschaltet, Sätze unbestätigt), I6/I9 (Web teilweise), M37 (nur Server).
- Nicht gebaut: M4 (nur erklärt), M5 (nur erklärt; Wechsel in die Sicht der Kraft gibt es nur in Demo-Konten), M13 (ungenaue Bilder und Standorte), I7 Web.
- Vom Leiter geändert: Vorlagen mit Nello umschreiben bleibt (Agent 4 hatte es gestrichen); Netto-Schätzung aus; iPhone „Zeiten freigeben" achtet auf die neue Prüfung; Start-Sperre ohne Unterschrift verdrahtet.
- Zu entscheiden (Stefan): Vertragstexte an Nello ja/nein; Netto-Schätzung; „Offene Aufgaben"-Erinnerung ab Werk aus; ein Objekt hat nur einen Auftraggeber; live.
- Stand 05:58: iPhone-Bau zum zusammengeführten Stand (71d5096b) ist grün: der Swift-Code aller Agenten kompiliert. Android-Bau zu 636368e1 wartet noch in der Schlange. Am Gerät weiterhin nichts gesehen.
- Stand 06:35: M37 am iPhone gebaut (EndSheet.swift): Objekt-Seite, Menü oben → „Objekt beenden“; Team, Person lange halten → „Zugang beenden“. Vorschau, Absagen oder Verlegen, Hinweis zur Kündigung auf Papier. Syntax geprüft, Bau läuft, nicht am Gerät gesehen; wirkt erst mit dem neuen Server. Web und Android offen. Android-Bau 52680710302 hing über 45 Minuten in der GitHub-Schlange.
- Stand 06:50: iPhone-Bau zu 541101f6 kompiliert (Schritt „Bauen“ grün; EndSheet, TeamView, ObjectDetail). Android-Bau läuft nach über einer Stunde Warteschlange.
- Stand 06:57: iPhone-Lauf zu 541101f6 ganz grün. Android: Bau grün (kompiliert), aber der Bedien-Test auf vier Geräten rot: „Aven ohne Vorschläge“ (RundgangTest.kt:390, im Nello-Fenster fehlt der Vorschlags-Chip). Ursache nicht geklärt; vorher scheiterte der Test schon früher am Demo-Einstieg, daher unklar, ob neu. Offen.
- Stand 12:30: Entscheidung 1 (Stefan 11:24 „wie es am besten ist"): Vorlagen mit Nello bleiben, aber Geldbeträge, Kontonummern, E-Mail, Telefon, Geburtsdatum und bekannte Namen gehen nur als Marken an das Modell (src/lib/ai/mask.ts, scripts/mask-check.ts grün). Offen: Anschriften werden nicht erkannt.
- Kernfluss-Test (scripts/e2e-core-flow.mjs) lokal gegen den zusammengeführten Stand: zuerst 21 Fehler, davon 12 neu durch den Team-Lauf. Behoben: Auftraggeber und Kräfte konnten Dokumente hochladen (jetzt: Auftraggeber nie, Kräfte nur ausdrücklich Persönliches), Planen am Server lehnte Einsätze ohne Objekt ab (ältere Apps). Jetzt 488 bestanden, 9 Fehler – dieselben 9 wie beim Stand vor dem Team-Lauf (Lohn nur per Vertragsänderung, Auto-Einteilung nur Ultra, Tarif der Testfirma): der Test ist dort älter als die Regeln. Offen: diese 9 Test-Schritte nachziehen.
- Entscheidung 2 (live): Empfehlung ja, einmal. Wartet auf Stefans Wort „live" (Regel in AGENTS.md und scripts/live.sh).
- Stand 13:05: Korrektur: Die „9 alten Fehler“ des Kernfluss-Tests waren mein Aufruf (ohne E2E_DATA_DIR, Datenordner nicht frisch). Richtig aufgerufen: ALLE 502 SCHRITTE BESTANDEN auf dem aktuellen Stand. Android-Bedientest: Ursache gefunden, der Test suchte die ganze Frage, die Karten zeigen seit dem 28.12. nur den Titel; Test angepasst, Bau läuft.
- Stand 13:40: M37 Web gebaut (EndDialog.tsx): Team → Firma → Objekt „Entfernen“ und Einstellungen → Mitglied „Entfernen“ öffnen die Vorschau mit Absagen/Verlegen. Lokal im Browser gesehen (Objekt, 9 Einsätze, Verlegen), das Beenden selbst nicht ausgelöst. ApproveDialog: schwarze Taste jetzt blau. Android offen.
- 13:45: iPhone-Lauf 52736203390 scheiterte ohne Bau: GitHub hatte keinen Mac frei („job was not acquired by Runner“). Neu gestartet.
- 12:57 Stefan: „doch einmal live für dich zum testen“. Ein Live-Gang mit scripts/live.sh, danach wieder ohne Bau.
- 13:20: Live-Gang versucht (scripts/live.sh): Vercel hat den Bau abgebrochen („Canceled by Ignored Build Step", Sperre im Vercel-Projekt). Der zweite Lauf mit `--sperre-auf` wurde von der Schutzprüfung dieser Sitzung blockiert und nicht ausgeführt. Stand: nichts live, vercel.json wieder auf "deploymentEnabled": false. Wartet auf Stefan (selbst im Terminal starten oder hier freigeben).
- M13 (ungenaue Bilder/Standorte): am Server auf main schon geregelt (Objekt ohne Straße bekommt keine Koordinaten und „needsPin"); wirkt erst nach dem Live-Gang. Am Gerät danach prüfen.
- 13:26: iPhone-Lauf 52736203390 zum zweiten Mal ohne Bau gescheitert (GitHub: kein Mac frei), wieder neu gestartet. Android-Lauf 52741923706 wartet seit 47 Minuten in der Schlange.
- Stand 14:05 (Stefan 13:34 „dann mach das"): M5 gebaut am iPhone: Mehr → „Sicht der Kraft" / „Zurück zur Leitung" für echte Leitungen (gleiche Person, eigene Daten, nur die Ansicht; gilt je Gerät). Syntax geprüft, Bau offen, nicht am Gerät gesehen. Web/Android offen.
- M4 gebaut am Server: bei Abrechnung „pro Einsatz" zählen sich überschneidende Schichten am Objekt als ein Einsatz (vorher jede Schicht einzeln). Typen geprüft, nicht mit Daten getestet. Offen: „Erwartet" aus dem Plan, Nebenkosten-Zuschlag.
- M37 Android: nicht nötig, Android kann Objekte und Mitglieder nicht entfernen.
- Offen M1: Von der Kraft abgelegte persönliche Dokumente (api/documents, personal) und die Nachweise der Karte (api/archiv/nachweise) sind zwei getrennte Ablagen; sie erscheinen noch nicht gemeinsam auf der Karte.
- 14:02 Stefan auf die Frage „Soll ich die Bau-Sperre für genau einen Bau aufheben und Stundello damit einmal live stellen?“: „ja“.
- 14:05: LIVE. scripts/live.sh --sperre-auf, ein Bau, Vercel „Deployment has completed". stundello.com/api/version meldet c8292aabed45 (Stand mit Team-Lauf, Ende-Logik, Maske, Sicht der Kraft, Umsatz). Danach wieder "deploymentEnabled": false und keine ignoreCommand-Zeile. /archiv antwortet 200. Nicht geprüft: Abläufe mit echtem Konto am Gerät.
- Xcode: Mac-Ordner ist auf ec65913d. Start-Taste konnte ich nicht drücken (Xcode-Fenster liegt auf einem anderen Schreibtisch, der Mac zeigt eine Vollbild-App). Stefan startet selbst.
- 14:12: iPhone-Lauf 52751265669 grün (Sicht der Kraft, DocScan „personal“ kompilieren). Android grün samt Bedien-Test.
- [x] M38 (iPhone gebaut, nicht am Gerät gesehen; Web/Android offen) (14:12) Marktplatz in der App erst einmal herausnehmen: kein Icon mehr; nur ein Einstieg „Marktplatz ansehen“. Aktivieren erst mit Pro; davor eine Einführung. Aktiviert wird er groß und zeigt alles.
- [~] M39 (iPhone: Gesicht im Ring gebaut; Seite weiter ausbauen offen) (14:13/14:14) Marktplatz „Leute": immer mit Profilbild (statt nur der Zahl im Ring). Die Seite insgesamt ausbauen.
- [x] M40 (iPhone gebaut: Dauer mit einem Tipp, Schritte ±15 min/±1 h; Nello im Planen-Blatt gebaut 15:40, Thema „einsatz“ am Server, Test scripts/einsatz-nello-check.ts; Server-Teil nicht live) (14:19) Einsatz planen: Zeit einstellen einfacher und schneller (Kasten 08:00 – 16:00 mit Früh/Tag/Spät), mit Nello wie besprochen oder von Hand.
- [x] M41 (Früh-Zuschlag neu am Server: Regel, Rechnung, Lohnzettel, Export, Web-Einstellung; iPhone: Seite „Zuschläge" unter Löhne. Test scripts/frueh-check.ts. Server-Teil nicht live, iPhone-Seite nicht am Gerät gesehen) (14:19) Zuschläge für Früh- und Nachtschicht festlegen lassen und in Lohn usw. einrechnen, ausbauen. (Am Server gibt es Zuschlags-Regeln für Nacht/Sonntag/Feiertag in den Lohn-Einstellungen; prüfen, was fehlt und wo man sie am iPhone einstellt.)
- [x] M42 (Server, Web, iPhone gebaut; Server-Teil nicht live) (14:21) Live-Standort: die Leitung schaltet ihn nicht einfach an. Die Kraft kann ihn nur als Ausnahme einschalten, mit Bestätigung der Leitung in der App; die Leitung bekommt dazu eine Push-Nachricht.
- [x] M43 (iPhone gebaut, nicht am Gerät gesehen; Android offen) (14:24) Einladen-Blatt: die Gesichter-Gruppe oben („Dein Team wartet“) geiler machen. Regel für die ganze App: Profilbilder nie mit weißem Rand, immer ohne Rand.
- 15:17 iPhone-Bau 52761795753 grün (Stand 5e0dab03: M38–M43). Kern-Test lokal: alle Schritte bestanden, mit neuem Schritt zum Live-Standort.
- [x] M44 (lokal gebaut und hell am Rechner und Handy angesehen; dunkel nicht geprüft; nicht live. Bilder-Raster ist jetzt ein Raster ohne Fotos, Inhalt blieb) (14:35) Website /gebaeudereinigung: einiges rausnehmen, was schlecht aussieht (Bilder-Raster „Für jede Art von Objekt“ mit blauem Schleier, Fragen-Block mit viel Leere); alle Abstände auf der Seite stimmen nicht; Kalender-Grafik groß mittig in den Hero, Hintergrund ein einfacher Verlauf.
- [x] M45 (iPhone gebaut, nicht am Gerät gesehen; die feine Kante der äußeren Karten ist geblieben) (15:11) Heute-Karte nach der Schicht: keine Linie um den inneren Kasten (allgemein keine Linien), die Tasten darunter („Aufgaben“, „Noch eine Schicht“) gleich breit.
- 15:21 Stefan: „lass das mal kurz mit der website ich mache es lokal mache du nur app alles“ → Website (src/app Seiten, Website-CSS) nicht mehr anfassen, bis er es wieder sagt. Nur App (iPhone, Android, App-Server). M44 liegt schon auf main und in seinem Ordner (05f464d7).
- 16:35 iPhone-Bau für 274d938d (Nello im Planen-Blatt) zweimal ohne Rechner von GitHub abgebrochen (15 Minuten gewartet, kein Schritt gelaufen). Übersetzen dieses Stands also noch nicht geprüft. Letzter grün übersetzter Stand: b0d37315.
- [x] M46 (iPhone gebaut, nicht am Gerät gesehen) (15:56) Import-Blatt „Zeig oder erzähl mir, was du hast.“: geiler darstellen (Zeichen um die Kugel hängen links zusammen, zwei X übereinander, viel Leere).
- [~] M47 (iPhone: gewählte Kapseln, Tage, Gesichter nur noch leise getönt mit dunkler Schrift statt voller blauer Fläche, 43 Stellen; Haupttaste, Zähler, Erledigt-Marken bleiben blau. Nicht am Gerät gesehen) (16:08) In der App weniger Blau, weniger Farbe, moderner.
- [~] M48 (iPhone: eigene Karte für „Schicht beendet“ mit Gesicht, Grund in leichtem Rot und Taste „Zeit freigeben“/„Ansehen“; Leitung mit Team liest „selbst gearbeitet“. Kraft: unter den Objekten des Tages steht jetzt „Früher beendet: Grund“, „Zurückgegeben: …“ in leichtem Rot, „Wartet auf Freigabe“ oder „freigegeben“ (18:35); warum Volkers Minute in Stefans Karte stand, nicht gefunden: der Server liefert nur eigene Schichten) (16:18) Leitung auf „Heute“: „Volker hat die Schicht beendet“ und darunter „1 Min. gearbeitet“ liest sich, als hätte man selbst gearbeitet. Besser darstellen: Schicht erfolgreich beendet, von dort freigeben, und wenn zu früh beendet: warum so früh. Dieselbe Logik bei der Kraft (Volker) im Heute-Container.
- [x] M49 (iPhone gebaut: Kugel im Suchfeld, Zeile „Nello fragen“ über den Treffern, ganzer Satz geht beim Senden an Nello. Nicht am Gerät gesehen) (16:20) Suche und Nello sind noch nicht zusammengelegt, wie vorgestern gesagt. Alles weiter Schritt für Schritt abarbeiten.
- 17:05 iPhone-Bau 52781943492: Übersetzen grün für 7d8996db (enthält auch Nello im Planen-Blatt, M46–M49).
- [~] M50 (iPhone: Arabisch und Albanisch drin, je 3.244 Texte, in der Sprachwahl; Arabisch dreht die Leserichtung der ganzen App. Übersetzt von sechs Agenten, Platzhalter maschinell geprüft, von keinem Muttersprachler gelesen, am Gerät nicht gesehen. Offen: Android, Texte vom Server (Mitteilungen, Nello-Fragen) bleiben deutsch/englisch, Web nach Stefans Ansage nicht)
- [x] M51 (Blase und Nello-Ecke unten rechts raus, Chat öffnet weiter über „Kontakt“; lokal, nicht live, nicht im Browser angesehen) (17:36) Website: die Stundello-Blase unten rechts (Chat „Stefan & Ramon“) raus.
- [~] M52 (iPhone: Kugel neu gezeichnet nach dem Video, weiche Farbfächer in Grün, Limette, Bernstein, Rosa, Himmelblau mit auslaufendem Rand. Der Zeichen-Code läuft erst am Gerät, dort nicht gesehen. Web und Android haben noch die alte Kugel) (17:36) Nello bekommt eine neue Kugel wie im Video (Bildschirmaufnahme 14:38). Danach weiter mit allem.
- 18:20 Stefan: Arabisch und Albanisch „aber halt nur das für die app“. Sechs Agenten übersetzen die 3.240 iPhone-Texte (je Sprache drei Teile, Ergebnis unter /tmp/l10n). Web bleibt deutsch/englisch/polnisch/russisch.
- 19:05 iPhone-Bau 52802058633: Übersetzen grün für 07b013fe (Arabisch, Albanisch, Stand der Zeit bei der Kraft).
- [x] M53 (19:26 Stefan: „ja“ → der Server lehnt Einsätze ohne Objekt ab, sobald die Firma mehr als ein Objekt hat; bei genau einem setzt er es selbst. Kern-Test danach komplett bestanden; ein eigener Test-Schritt für die Ablehnung fehlt noch. Der alte Eintrag von morgen bleibt, bis ihm ein Objekt zugewiesen wird. Nicht live)
- [~] M54 (gebaut: Server `api/ai/supply` mit Regeln aus dem Namen und Foto-Erkennung über das Sprachmodell; iPhone: „Flasche fotografieren“ und „Nello ergänzt den Rest“ im Blatt, Tuchfarbe wird vorgeschlagen. Test scripts/supply-guess-check.ts. Foto-Weg nicht mit echtem Foto geprüft, braucht „live“ und den KI-Zugang der Firma) (18:28) Neues Putzmittel: mit Nello ausbauen, Foto-Erkennung, Farben von Nello vorschlagen lassen.
- [x] M55 (iPhone gebaut, nicht am Gerät gesehen) (18:29) Blatt „Zeiten freigeben“: besser darstellen; „Trotzdem freigeben“ färben; standardmäßig als Stapel; „Liste anzeigen“ ganz klein unten; Blatt-Höhe nach Inhalt; Griff oben und X fehlen.
- [~] M56 (Speichern klappt am Server, Volker stand danach auf 20; neu: nach dem Speichern kommt eine Meldung „20 Urlaubstage für Volker gespeichert“. Falls etwas anderes gemeint war, offen) (18:29) Abwesenheiten: Urlaubstage auf 20 bestätigen, dann passiert nichts, oben bleibt „22 von 22“.
- [x] M57 (Titel jetzt „Krankenschein“ in fester Größe, Satz mit Abstand rechts) (18:29) Abwesenheiten: Karte „Krankenschein verlangen“: Schrift wird kleiner, wenn rechts „Ab Tag 1“ steht, Text läuft bis an den Rand.
- [x] M58 (Wochentag am gewählten Tag wieder dunkel, zwei Stellen; Nello-Satz zweizeilig) (18:30) Einsatz planen: am gewählten Tag ist der Wochentag („Do“) nicht mehr lesbar (weiß auf heller Tönung, Folge von M47); Text bei Nello abgeschnitten.
- [x] M59 (Eingabe hellblau und rund; Kugel in Blautönen statt Grün. Nicht am Gerät gesehen; Web und Android haben weiter die alte Kugel) (18:31) Nello-Eingabe („Erzähl es Nello“) hellblau färben und ganz abrunden; Nello-Kugel ohne Grün, in Blau, überall.
- [x] M60 (iPhone gebaut) (19:17) Das Zeichen vor der Begrüßung („Guten Abend …“) auf „Heute“ weg, cleaner.
- 19:40 Android: große Marktplatz-Karte durch die Zeile „Marktplatz ansehen“ ersetzt (M38 für Android, ohne Einführung und Tarif-Schalter, der Marktplatz ist dort eine Web-Ansicht).
- [~] M61 (iPhone: Live-Scan gebaut und ins Putzmittel-Blatt eingebaut: Farbe live mit Namen, Gegenstand als Wort, „Übernehmen“ gibt Bild und Tuchfarbe weiter, Nello liest das Etikett. Nicht am Gerät gesehen. Rundgang: Foto läuft jetzt über den Live-Scan, leere Notiz bekommt Gegenstand und Farbe (20:05). Offen: Tücher-Blatt mit freien Farben, Android) (19:46) Live-Scan mit der Kamera: Farben und Gegenstände erkennen und live im Bild anzeigen (Flasche, Putzlappen; lila Lappen → „Lila“), per Foto füllt Nello alles aus; auch im Rundgang nutzen; Ansicht moderner. Dafür freien Code suchen.
  - Entscheidung 19:50: kein fremdes Git. Die Erkennung läuft mit Apples eingebautem Vision (auf dem Gerät, kostenlos, keine Lizenz) plus eigener Farbbestimmung. Ultralytics YOLO scheidet aus (AGPL-3.0, verlangt Offenlegung oder Kauf-Lizenz). Für Android später MediaPipe Object Detector (Apache 2.0).
- 19:58 Stefan: „baue auf höchstem Senior-Design-Team-Niveau aus dem Silicon Valley“ (gilt als Maßstab für den Live-Scan und alles Weitere).
- [x] M62 (20:03) Profilkarte: die Farbpunkte raus und ganz anders: Karten-Hintergründe wie die Wellen-Flächen der Website (editorial), mit verschiedenen Wellenformen zur Wahl. → gebaut: Karte mit gefüllten Wellen, jede der sechs Farbwelten hat eine eigene Wellenform; Wahl über sechs kleine Karten statt Punkten. Auf dem Gerät nicht gesehen.
- [x] M63 (Blatt „Zurückschicken“ öffnet jetzt niedrig, Regel in AGENTS.md. Offen: Wisch-Hinweise nur beim ersten Mal, Sicherheits-Pop-up je Wisch) (20:04/20:05) Blatt „Zurückschicken“: sieht schlecht aus und ist viel zu hoch. REGEL: Blatt-Höhe immer nach Inhalt. Freigabe-Stapel: die Wisch-Hinweise links/rechts („freigeben“ …) nebeneinander und nur beim ersten Mal zeigen, danach weg. Bei jedem Wisch fragt zur Sicherheit ein natives Pop-up nach. → Rest gebaut 30.12. abends: Hinweise nebeneinander und nur bis zum ersten Wisch; Wisch nach rechts fragt mit Systemfenster nach.
- [x] M64 (20:06) „So sehen dich andere“: Hintergrund anders; Trophäen/Punkte dort animiert zeigen; „Dabei seit“ nur als Zahlen. → gebaut: Datum als Zahlen (MM.JJJJ), eigene Karte zeigt Punkte hochzählend und Erfolge, die nacheinander aufleuchten, Bild ohne Ring; Hintergrund sind die neuen Wellen.
- [x] M65 (20:08) Heute-Karte „1 Min. selbst gearbeitet / Injoy“: verwirrt. Wegklickbar oder „abschließen“, dezenter, besser dargestellt (Vorschlag machen). Statt Zeichen immer das Bild des Objekts, das Zeichen klein unten rechts daran. → gebaut: „Abschließen" macht die Karte für heute zur ruhigen Zeile (ein Tipp holt sie zurück); Objektbild größer mit kleinem Zeichen unten rechts.
- [x] M66 (20:09) Suche: Tipp auf die Nello-Kugel links → weißer, flüssiger Hintergrund kommt animiert, Nello mittig, live sprechen. Oder live in die Suche diktieren; das Textfeld wächst mit dem Text, aber nicht zu groß. → gebaut: Kugel in der Suche öffnet bei leerem Feld das Gespräch mit Nello auf weißem, fließendem Grund; Mikrofon im Feld diktiert live hinein; Feld wächst bis vier Zeilen. Ungesehen.
- [x] M67 (20:10) Formulare: versteht keiner, Antippen bringt nichts. Logik klären und verständlich machen. → gebaut: „Ausfüllen" mit Pfeil, fertige Vorlagen mit Taste „Übernehmen", einem Satz dazu und einer Meldung danach; Vorlagen der Firma zeigen „Im Team sichtbar / Ausgeblendet".
- [x] M68 (20:16) Formular bearbeiten: das Blatt besser machen. → gebaut: Abstand unter dem Griff wie in allen Blättern, Taste verdeckt nichts mehr.
- [x] M69 (20:18) Neues Objekt mit Nello: verwirrend. Nello soll den Namen aus dem Gesagten erkennen („Das Projekt heißt 38 Tage“ → Name „38 Tage“) und den Namen bestätigen lassen; stimmt er nicht, noch einmal eintippen. → gebaut am Server (wirkt erst nach „live"): Name aus dem Satz („Das Projekt heißt 38 Tage"), Nachfrage „Stimmt das?" mit Ja/Nein, bei Nein neu fragen, ein anderer Name gilt direkt. Test 69 richtig.
- [x] M70 (20:19) Neues Objekt: die Marke „Praxis“ und das Eingabefeld „Schreib oder sprich“ mit „Antworten“ erkennt man kaum (zu blass). → gebaut: Vorschläge als getönte Tasten, Feld und „Antworten" kräftiger.
- [x] M71 (20:19) Blatt „… ist angelegt“: zu hoch, Höhe nach Inhalt. Farbe des Objekt-Zeichens wählbar. → gebaut: Farbe des Zeichens im Blatt wählbar, Höhe nach Inhalt (greift nur, wo der Aufrufer keine Höhe setzt; ungesehen).
- [x] M72 (20:20) Neues Objekt angelegt, keine Schicht geplant: warum steht auf „Heute“ schon „Schicht starten“? → gebaut: neues Objekt ohne Plan zeigt eine Reihe „Schicht planen" und „Jetzt starten" statt der großen Start-Taste; die Zeile „Schicht planen" darüber entfällt.
- [x] M73 (20:21) Einladen-Blatt: die Gesichter oben dürfen nicht verblasst sein (oberes Bild läuft in den weichen Rand). → gebaut: mehr Luft oben, der weiche Rand erreicht die Gesichter nicht mehr.
- [x] M74 (bei „Hallo“ winkt wieder die Hand als natives Emoji) (20:22) Das winkende Hallo-Zeichen vor der Begrüßung wieder hin, nativ (nur bei „Hallo“).
- [x] M75 (behoben: gewählter Tag wieder weiß auf Blau, Marke weiß mit blauer Zahl; restliche App auf denselben Fehler durchsucht, keine weitere Stelle gefunden) (20:27) Plan, Tagesleiste: am gewählten Tag ist die Zahl-Marke schwarz und die Schrift dunkel auf Blau. Muss weiß sein. Solche Fehler nicht machen.
- [~] M76 (20:27) Überall, wo man selbst angezeigt wird, steht „Ich“ statt des eigenen Namens (z. B. im Einsatz-Blatt, in der Wer-Auswahl). → teilweise: „Ich" in Team live, Team, Objekt-Team, Heute, Kalender. Weitere Stellen (Chat, Freigaben, Verträge) offen.
- [x] M77 (grau) (20:28) „Erzähl es Nello“ im Planen-Blatt: grau statt hellblau.
- [x] M78 (Start-Taste überall glatt blau ohne Verlauf; „Ort ändern“ unter der Karte eines neuen Objekts weg, bleibt in den drei Punkten. Offen: Planen und Starten zu einer klaren Reihe zusammenführen, siehe M72) (20:47) Heute nach neuem Objekt („Neu angelegt“): sieht schlecht aus, zu viele Tasten (Schicht planen, Schicht starten, Karte, Ort ändern), der blaue Verlauf gefällt nicht. → Rest gebaut, siehe M72.
- [x] M79 (iPhone: neuer Abschnitt „Wer fehlt“ für die Leitung, mit Hinweis, wenn niemand fehlt; nicht am Gerät gesehen) (20:48) Abwesenheiten: auf der Seite stehen nirgends die Abwesenheiten selbst (wer wann fehlt, offene Anträge). Müssen oben sichtbar sein.
- 21:15 iPhone-Bau 52827304649: Übersetzen grün für 458e30c1 (M75, M77, M74, M63 teilweise, M78 teilweise, M79).
- [x] M80 (21:02) Abwesenheiten: Karte „Krankenschein“ verbessern. → gebaut: Zeichen, Titel, Satz und drei direkt antippbare Möglichkeiten statt Menü.
- [ ] M81 (21:03) „Team heute“: steht dort man selbst, dann „Ich“ statt „Stefan“ (gehört zu M76). Zwei Konten mit Namen „Stefan“ stehen dort als „Stefan, Stefan“.
- [x] M82 (21:04) Team-Einsätze: arbeiten zwei an einer Schicht, das dezent, aber gut erkennbar kennzeichnen, mit sauberer Logik. → gebaut im Kalender der Leitung: gleiches Objekt, gleicher Tag, überlappende Zeit → Gesichter der anderen und „zu zweit" / „zu 3.".
- Reihenfolge offen (Stand 21:15): M62, M63 Rest, M64, M65, M66, M67, M68, M69, M70, M71, M72 mit M78 Rest, M73, M76 mit M81, M80, M82; davor liegend: Tücher-Blatt mit freien Farben (M61 Rest), Android (Kugel, Scan, Zuschläge, Sprachen), Web-Kugel.
- [x] M83 (21:05) Xcode zeigt sehr viele Warnungen (38): vor allem „'+' was deprecated in iOS 26.0“ bei zusammengesetzten Texten (Text + Text → Text mit Einfügungen), dazu veraltete Karten-Aufrufe (placemark, MKPlacemark), GoogleSignIn init(), export()/status in ChatAttachments, „captured var 'both'“ in AddressFinder. Alle wegmachen, ohne das Aussehen zu ändern. → gebaut: 18 Text-Verkettungen umgeschrieben, Video-Export, Karten-Link und „both" bereinigt. Bewusst offen: `item.placemark` in AddressFinder (neue Karten-Schnittstelle liefert keine Postleitzahl) und das Ersatz-Fenster in GoogleSignIn.
- [x] M84 (21:11) Formular ausfüllen (z. B. Schadensmeldung): das Blatt sieht schlecht aus. Zu überarbeiten: Nello-Zeile (zweizeiliger Satz macht die Kapsel klobig → einzeilig oder Karte mit weicherer Ecke), „Pflicht“ neben jedem Feld (leiser, z. B. nur ein Punkt oder ein Satz oben), leere Felder ohne Beispieltext, Abstände, „Einreichen“ überdeckt den Inhalt darunter. Gehört zu M67/M68. → gebaut: Nello-Zeile als weiche Karte, Pflicht als Punkt mit einem Satz oben, Beispieltexte in leeren Feldern.
- [x] M85 (21:11) Formular „Material-Checkliste“: sieht genauso schlecht aus wie M84 (gleiche Nello-Zeile, Schalter ohne Fläche direkt auf dem Blatt, „Einreichen“ über dem Inhalt). Zusammen mit M84 überarbeiten: Schalter in ruhige Zeilen/Karten, gleiche Abstände. → gebaut: Schalter als Zeilen in einer ruhigen Fläche.
- [~] M86 (21:12) Material als ein Ort für alles: Bestellungen mit „geliefert“ und Vorschau, dazu alles Vorhandene (Putzmittel, Geräte, Tücher usw.) auf einer Seite unter „Material“, oben mit einem Umschalter (eine Reiter-Reihe, nie zwei). Dafür fallen die einzelnen Menüpunkte weg, die verwirren. Inhalte bleiben, sie ziehen nur um. → teilweise: „Material" in der Verwaltung hat einen Umschalter Bestellungen / Geräte. Offen: „Vorhanden" (Putzmittel, Tücher) als eigener Teil und „geliefert" mit Vorschau; Frage je Objekt oder firmenweit unbeantwortet.
- [~] M87 (21:13) „Verwaltung“ ist zu groß: Punkte zusammenführen (z. B. Material mit Putzmitteln und Geräten, siehe M86; Löhne mit Zuschlägen, Verdienst und Lohndaten; Zeiten freigeben mit Stunden). Die blauen Tasten dort überall raus. Inhalte bleiben erreichbar, nur weniger Menüpunkte. → teilweise: Zeiten (Freigeben, Stunden), Lohn (Löhne, Verdienst, Lohndaten, Geschützt) und Material (Bestellungen, Geräte) je eine Zeile mit Umschalter; 28 → 23 Zeilen. Offen: welche blauen Tasten gemeint sind.
- [x] M88 (21:14) Vertrag nach Ablehnung: den Hinweis „Stefan 2 hat abgelehnt“ besser darstellen, mit Profilbild der Person, wann abgelehnt und, wenn angegeben, warum. Leere Stellen im Vertragstext (Unterstriche bei Anschrift, Beginn, Objekt, Stunden) fallen dort auch auf. → gebaut: Karte mit Profilbild, Zeitpunkt und Grund; ohne Grund steht ein Hinweis. Lücken im Vertrag vor dem Schicken anzeigen ist noch offen.
- [x] M89 (21:14) Blatt „Was soll anders sein?": oben zu viel leerer Raum, Zurück-Knopf und Titel sitzen zu tief; Zeile „Mit Nello ergänzen" besser darstellen. → gebaut: Zurück und Titel in einer Zeile direkt unter dem Griff; Nello-Zeile mit Kugel und einem Satz.
- [x] M90 (21:15) Regel für die ganze App: Leere Zustände („Keine Schlüssel" usw.) immer vertikal mittig im Bildschirm, wenn sonst nichts dort steht. Jetzt sitzen sie zu hoch. Überall gleich. → gebaut für alle leeren Zustände (EmptyState, EmptyHead), Regel in AGENTS.md. Auf dem Gerät noch nicht gesehen.
- [~] M91 (21:16) Versicherung eintragen: groß ausbauen. Große Liste aller Versicherungen/Krankenkassen, passend zum Standort, Standort selbst erkennen, neuartig und stark gestaltet. → 31.12. 02:20 gebaut als Krankenkasse der Mitarbeiter (ohne Antwort so entschieden): Blatt mit Suche, oben die Kassen der Region (aus der Postleitzahl im Formular oder der Adresse eines Objekts), darunter rund 50 bundesweite, jeder andere Name eintragbar. Liste aus meinem Wissen, nicht amtlich abgeglichen. Versicherungen der Firma nicht gebaut.
- [x] M92 (21:16) Team live: Kopfkarte „Gerade arbeitet niemand" besser machen (Titel läuft ins Zeichen rechts, Abstand zur Liste darunter). → gebaut: Titel bricht vor dem Zeichen um. Rest (Abstand, mehr) offen.
- [~] M93 (22:05) Nello in der App kann alles, was die Website über Nello sagt: per Sprechen Aufgaben, Objekte, Material, Einsätze usw. auslösen; beim anderen kommt es an. Vor jedem Auslösen fragt Nello nach („Soll das geschickt/geplant werden?"), Antwort ja / nein / anders. Sprechen steht an erster Stelle, überall wird gezeigt, dass man es so machen kann. Moderner darstellen. Muss fertig und funktionierend sein. → Stand 30.12. 22:40: Nachfrage-Karte mit Ja / Nein / Anders (auch getippt), „Mit Nello sprechen" an erster Stelle, zwei neue Kacheln. Server-Regeln neu für Material bestellen, Urlaub/frei beantragen, Einladen per Adresse (Test `scripts/nello-auftrag-check.ts`, 11 PASS). Die neuen Server-Regeln wirken auf dem iPhone erst nach „live". Offen: Ersatz finden und Stundenzettel/Lohn-Export per Satz ohne Sprachmodell, Hinweise auf Nello auf den einzelnen Seiten, Android.
- [x] M94 (23:55) „Mehr": Zeichen wie im Bild (Einstellungen einer anderen App): schlichte Linien-Zeichen in Schriftfarbe statt der 3D-Bilder. → gebaut: alle Listenzeilen (Mehr, Verwaltung, Schnellzugriff) zeigen Linien-Zeichen in Schriftfarbe; die 3D-Bilder bleiben bei den leeren Zuständen.
