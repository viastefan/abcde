# Stundello für iOS: App Store Connect und App Review

Stand: 13. Dezember 2026. Dieses Dokument sagt, was in App Store Connect
einzutragen ist, welche Richtlinie durch welche Datei erfüllt wird und was
noch niemand geprüft hat. Der Code wurde von Hand geschrieben und **nicht
kompiliert**; siehe den letzten Abschnitt.

## 1. Einträge in App Store Connect

| Feld | Eintrag |
|---|---|
| Name | Stundello |
| Bundle-ID | `de.stundello.app` |
| Primäre Sprache | Deutsch |
| Weitere Sprachen der App | Englisch, Polnisch, Russisch |
| Kategorie | Wirtschaft (zweite Kategorie: Produktivität) |
| Geräte | iPhone und iPad (`TARGETED_DEVICE_FAMILY: "1,2"`), also auch iPad-Bildschirmfotos nötig; wer das nicht will, stellt vor der Einreichung auf `"1"` |
| Preis | kostenlos, keine In-App-Käufe |
| Datenschutz-URL | https://stundello.de/datenschutz |
| Support-URL | https://stundello.de/impressum (Kontakt: dirnbergerstefan8@gmail.com) |
| Marketing-URL | https://stundello.de (freiwillig) |
| Urheberrecht | Name des Anbieters laut Impressum |

Vor der Einreichung prüfen: Beide Adressen müssen ohne Anmeldung erreichbar
sein. Zieht die Web-App auf eine eigene Domain um, die drei Adressen in
`Stundello/AppConfig.swift` und hier anpassen.

### Beschreibung

Der Hinweis auf das Sprachmodell steht dezent am Schluss. In der App fragt Aven weiterhin
einmal um Erlaubnis und nennt Anthropic beim Namen: das verlangt Apple (Richtlinie 5.1.2).

**Deutsch**

> Stundello ist für Reinigungsfirmen und ihre Teams. Ein Tipp startet die Schicht, ein Tipp beendet sie.
>
> Für dein Team
> • Arbeitszeit mit Pause, auch ohne Standort
> • Dein Plan mit Adresse und Hinweisen
> • Aufgaben abhaken, Raum für Raum
> • Chat mit Fotos, Dateien und Gruppen je Objekt
> • Urlaub und Krankheit melden, Verdienst ansehen
>
> Für die Leitung
> • Sehen, wer gerade arbeitet
> • Zeiten prüfen und freigeben
> • Objekte, Schlüssel, Geräte und Material an einem Ort
> • Kontrollen, Formulare, Verträge und Rechnungen
>
> Dein Standort
> Stundello fragt nur beim Start und Ende einer Schicht, und nur wenn du zustimmst. Nie im Hintergrund.
>
> Deutsch, Englisch, Polnisch und Russisch. Ohne Werbung. Zum Ausprobieren gibt es eine Demo ohne Konto.
>
> Aven, dein Assistent, nutzt nur mit deiner Erlaubnis ein Sprachmodell von Anthropic in den USA. Mehr dazu: stundello.de/datenschutz

**Englisch**

> Stundello is for cleaning companies and their teams. One tap starts the shift, one tap ends it.
>
> For your team
> • Working time with breaks, also without location
> • Your rota with address and notes
> • Tick off tasks, room by room
> • Chat with photos, files and a group per site
> • Report holiday and sickness, see your earnings
>
> For managers
> • See who is working right now
> • Check and approve times
> • Sites, keys, devices and supplies in one place
> • Inspections, forms, contracts and invoices
>
> Your location
> Stundello only asks at the start and end of a shift, and only if you agree. Never in the background.
>
> German, English, Polish and Russian. No ads. Try the demo without an account.
>
> Aven, your assistant, uses a language model from Anthropic in the USA, only with your permission. More: stundello.de/datenschutz

### Export-Compliance

Frage „Verwendet deine App Verschlüsselung?“: Die App nutzt nur die
Verschlüsselung des Systems (HTTPS über `URLSession`), keine eigene.
In der Info.plist steht `ITSAppUsesNonExemptEncryption = false`
(`project.yml`), damit entfällt die Frage bei jedem Build. Antwort, falls
sie doch gestellt wird: keine der genannten Algorithmen, ausgenommen.

### Altersfreigabe

Im Fragebogen überall „Nein“ bzw. „Keine“, mit einer Ausnahme:

- Die App enthält einen Chat zwischen Menschen derselben Firma
  (nutzergenerierte Inhalte, nicht öffentlich). Die Frage nach
  Nachrichten oder Chat mit Ja beantworten.
- Kein uneingeschränkter Webzugriff, kein Glücksspiel, keine Gewalt,
  keine Werbung.

Erwartetes Ergebnis: niedrigste Stufe (4+), sofern Apples aktueller
Fragebogen für Chat-Funktionen keine höhere Stufe verlangt.

### Datenschutz-Angaben („App Privacy“)

Stand 16.12.2026. Die App spricht mit der eigenen API; Aven gibt Fragen nur mit
Erlaubnis an ein Sprachmodell weiter (Vercel, Anthropic). Karten kommen von
Apple und Google. Kein Werbe- oder Analyse-SDK:

Tracking: **Nein**. Daten werden erhoben: **Ja**, und zwar:

| Datentyp | Was genau | Mit der Person verknüpft | Tracking | Zweck |
|---|---|---|---|---|
| Kontaktinformationen: E-Mail-Adresse | Anmeldung per Code | Ja | Nein | App-Funktionalität |
| Kontaktinformationen: Name | Name im Konto, sichtbar im Team | Ja | Nein | App-Funktionalität |
| Kontaktinformationen: Physische Adresse | Anschrift, nur zum Freischalten im Marktplatz | Ja | Nein | App-Funktionalität |
| Standort: Genauer Standort | nur im Moment von Start und Ende einer Schicht, nur mit Erlaubnis | Ja | Nein | App-Funktionalität |
| Nutzerinhalte: Andere Nutzerinhalte | Chat-Nachrichten, abgehakte Aufgaben, Arbeitszeiten | Ja | Nein | App-Funktionalität |
| Standort: Ungefährer Standort | Marktplatz schätzt die Stadt aus der IP-Adresse | Ja | Nein | App-Funktionalität |
| Nutzerinhalte: Fotos oder Videos | Profilbild, Rundgang, Chat, Belege, Geräte | Ja | Nein | App-Funktionalität |
| Nutzerinhalte: E-Mails oder Textnachrichten | Chat im Team und zu Aufträgen | Ja | Nein | App-Funktionalität |
| Nutzerinhalte: Audiodaten | Gespräch mit Aven, Apple wandelt es in Text um, keine Speicherung | Ja | Nein | App-Funktionalität |
| Finanzdaten: Andere Finanzdaten | Stundenlohn, Verdienst, Wunschlohn; im Marktplatz Steuernummer und Steuer-ID, nur zum Freischalten | Ja | Nein | App-Funktionalität |
| Kennungen: Geräte-ID | Push-Kennung von Apple, sobald Push eingeschaltet ist | Ja | Nein | App-Funktionalität |
| Kennungen: Nutzer-ID | Konto und Sitzung (Cookie) | Ja | Nein | App-Funktionalität |

Nicht erhoben: Kontakte, Suchverlauf, Nutzungsdaten für Analyse, Diagnosedaten.
Krankmeldungen enthalten nur den Zeitraum, keine Gesundheitsdaten. Dasselbe steht in
`Stundello/PrivacyInfo.xcprivacy`; beide müssen übereinstimmen.

Ehrlicher Hinweis: Wer in den Chat-Nachrichten eine eigene Zeile
„Nutzerinhalte: E-Mails oder Textnachrichten“ ankreuzen möchte, kann das
tun; dann denselben Typ im Privacy-Manifest ergänzen.

### Hinweise für die Prüfung („App Review Information“)

Anmeldung erforderlich: Ja. Kein Passwort nötig. Text für das Feld
„Notes“ (auf Englisch einreichen):

> Stundello is a time tracking and shift planning app for cleaning
> companies. Accounts sign in with a one-time code sent by email; there is
> no password. Sign in with Apple and Google are also available.
>
> To review without an account: on the first screen tap "Demo ansehen"
> ("View demo") and choose "Als Leitung" (manager) or "Als Mitarbeiter"
> (team member). This opens a shared sample company with sample data.
>
> Account deletion: tab "Mehr" (More) > "Konto löschen" (Delete account).
> In the shared demo account the flow is shown, but nothing is deleted on
> the server because all reviewers share that account; in a real account
> the same screen deletes the account (confirmation with the account's
> email address).
>
> Location is requested only when a shift is started or ended (When In
> Use). The app works fully if location is denied. There is no background
> location.
>
> The team chat is private to members of one company. A message can be
> reported by long-pressing it ("Nachricht melden"), and a person can be
> hidden ("Person ausblenden"). Reports reach us by email and are handled
> within 24 hours.
>
> The app has no purchases. Plans are handled by the company owner outside
> the app; the app shows no prices and no links to purchases.

Demo-Konto-Felder (Benutzername, Passwort): leer lassen bzw. „not
required, see notes“. Kontaktdaten der Prüfung: Name, Telefon und E-Mail
des Anbieters.

Die Zusage „innerhalb von 24 Stunden“ in den Hinweisen ist eine Zusage an
Apple: Meldungen an dirnbergerstefan8@gmail.com müssen dann auch wirklich
so schnell bearbeitet werden. Sonst den Satz anpassen.

## 2. Richtlinien und die Datei, die sie erfüllt

| Richtlinie | Anforderung | Erfüllt durch |
|---|---|---|
| 5.1.1(v) | Konto in der App löschen | `Stundello/Views/SettingsView.swift` (`DeleteAccountSheet`): Mehr, Deine Daten, „Konto löschen“, Bestätigung mit der eigenen E-Mail, `POST /api/privacy` mit `action: "deleteAccount"`, danach Abmeldung (`AppState.leaveAfterDeletion`). Wer eine Firma führt, stellt einen Antrag mit 30 Tagen Frist; Stand und „Antrag zurücknehmen“ stehen in derselben Ansicht |
| 5.1.1(i) | Datenschutzerklärung in der App und vor der Anmeldung | `WelcomeView.swift` (Links Datenschutz und Impressum auf dem ersten Bildschirm), `LoginView.swift` („Datenschutz lesen“), `SettingsView.swift` (Rechtliches und Hilfe) |
| 5.1.1(ii), 5.1.2 | Nur erklärte Berechtigungen, Funktion auch ohne | `project.yml`: einzig `NSLocationWhenInUseUsageDescription`, übersetzt in `*.lproj/InfoPlist.strings`. Erklärung vor der System-Frage: `LocationIntroSheet` in `HomeView.swift`. Einwilligung vor dem Sprachmodell: `AvenConsent.swift`. Ohne Erlaubnis startet die Schicht ohne Standort (`AppState.startShift`). Kamera, Mikrofon und Spracherkennung fragt das System erst beim ersten Benutzen. Keine Kontakte |
| 5.1.1 Datenexport | Auskunft über eigene Daten | `SettingsView.swift`: „Meine Daten exportieren“, `POST /api/privacy` mit `action: "export"`, Datei zum Teilen |
| Privacy-Manifest | Datentypen und Gründe für geschützte APIs | `Stundello/PrivacyInfo.xcprivacy`: Tracking aus, dieselben Datentypen wie oben, `NSPrivacyAccessedAPICategoryUserDefaults` mit Grund `CA92.1` (Sprache, Darstellung, Demo-Merker, ausgeblendete Personen) |
| Export | Keine eigene Verschlüsselung | `project.yml`: `ITSAppUsesNonExemptEncryption: false` |
| 3.1.1, 3.1.3 | Keine Käufe am System vorbei | Die App verkauft nichts, zeigt keine Preise und sagt nicht, wo man den Tarif wechselt oder kauft (seit 28.12.2026 auch nicht mehr bei den Räumen und in der Planung). Den Namen des Tarifs zeigt sie (`TarifTag`, `MyPlanCard`, „Ab Plus dabei“). Offene Fragen dazu in Abschnitt 3 |
| 4.2 | Echte native App | Alle Ansichten sind SwiftUI (`Stundello/Views/`), kein WebView. Datenschutz und Impressum öffnen sich im Browser des Systems |
| 4.8 | Anmeldung mit Drittanbietern | Neben dem E-Mail-Code gibt es Google (`GoogleSignIn.swift`) und „Mit Apple anmelden“ (`AppleSignInKey.swift`, `lib/apple-app.ts`). Im Bau für den App Store erscheint Google nur zusammen mit Apple. Eingeschaltet, sobald `APPLE_TEAM_ID`, `APPLE_KEY_ID` und `APPLE_PRIVATE_KEY` in Vercel stehen. Beim Löschen des Kontos wird der Zugang bei Apple widerrufen; löscht das Team ein Inhaber-Konto von Hand, vorher `forgetApple` aufrufen |
| 1.2 | Nutzergenerierte Inhalte | `ChatView.swift`: langes Drücken auf eine fremde Nachricht, „Nachricht melden“ (vorbereitete Mail an die Adresse aus dem Impressum, weil die API keine Melde-Route hat), „Person ausblenden“ in der Liste und im Verlauf, Kontakt unter Mehr, Hilfe und Kontakt. Der Chat ist nicht öffentlich, nur Menschen derselben Firma |
| 2.5.4 | Hintergrund-Dienste | Keine `UIBackgroundModes` in `project.yml`, leere Entitlements (`Stundello.entitlements`), Standort nur „Beim Verwenden“ |
| 2.1 | Vollständigkeit, Demo-Zugang | „Demo ansehen“ auf dem ersten Bildschirm (`WelcomeView.swift`, `POST /api/auth/demo`), keine Platzhalter-Ansichten |
| 2.3.3, 2.3.7 | Bildschirmfotos und Name | Name „Stundello“; Bildschirmfotos müssen aus der gebauten App stammen (noch offen) |
| 5.1.1(iv) | Zugang ohne Zwang zur Erlaubnis | Ablehnen des Standorts ändert nichts an der Funktion |

## 3. Offene Punkte vor der Einreichung

1. **Chat (Richtlinie 1.2), seit 16.12.2026 gebaut:** Regeln vor der ersten
   Nachricht, Melden mit Grund an die Leitung (über die einzige Leitung an
   das Stundello-Team), Entfernen für alle, Blockieren auf dem Server.
   Noch am Gerät prüfen. Meldungen an dirnbergerstefan8@gmail.com müssen innerhalb
   von 24 Stunden beantwortet werden, dafür braucht es ein gelesenes Postfach.
2. **Konto löschen in der Demo:** erledigt, der Server lehnt es ab.
3. **Neues Konto ohne Firma:** Wer sich in der App zum ersten Mal anmeldet
   und keiner Firma angehört, sieht „Heute“ mit eigener Schicht. Firma
   gründen, Team einladen und Einladungen annehmen gibt es in der App noch
   nicht (das läuft im Web). Im Prüf-Text nicht als Funktion der App
   beschreiben.
4. **Fehlertexte der API** kommen immer auf Deutsch, auch wenn die App auf
   Englisch, Polnisch oder Russisch steht.
5. **Bildschirmfotos** (6,9 Zoll) aus der gebauten App aufnehmen.
6. **App-Icon:** `icon-1024.png` stammt aus `public/brand/` der Web-App,
   ohne Transparenz. Am Gerät ansehen.
7. **Übersetzungen** (Englisch, Polnisch, Russisch) wurden ohne
   Muttersprachler geschrieben; vor dem Start gegenlesen lassen.
8. **Tarif und Regel 3.1.1 (gelesen am 28.12.2026):** Die App darf anderswo
   gekaufte Tarife freischalten, wenn sie nur an Firmen für ihre Beschäftigten
   verkauft wird (3.1.3(c)). Verkäufe an Einzelne müssen über den In-App-Kauf
   laufen. Das eigene Plus für eine einzelne Person (`eigenerTarif`,
   `bookOwnPlan`) passt nicht dazu. In der EU gilt schon ein Hinweis ohne
   Link als Angebot außerhalb der App: Er braucht Apples Berechtigung
   „StoreKit External Purchases or Offers Entitlement“, die wir nicht haben.
9. **„Leitung um Plus bitten“:** am 28.12.2026 aus der iPhone-App genommen,
   im Web gibt es die Taste weiter. Die Leitung sieht deren Mitteilung
   „Buchst du Plus für die Firma …“ auch in der iPhone-App (`api/me/plan`).
10. **„Mit Apple anmelden“ einschalten** (braucht das bezahlte Apple Developer
    Program): Bei der App-ID `de.stundello.app` die Fähigkeit „Sign in with
    Apple“ einschalten, unter Keys einen Schlüssel dafür anlegen (derselbe kann
    auch Push), dann in Vercel `APPLE_TEAM_ID`, `APPLE_KEY_ID` und
    `APPLE_PRIVATE_KEY` eintragen und live stellen. Damit Mails an verborgene
    Adressen ankommen, bei Apple unter „Sign in with Apple for Email
    Communication“ die Absender-Domain eintragen. Danach am Gerät mit einem
    TestFlight-Bau prüfen, im Bau aus Xcode (Debug) gibt es die Taste nicht.
11. **Händlerstatus (DSA):** Ohne geprüfte Angaben zum Händler zeigt Apple die
    App in der EU nicht. Anschrift, Telefon und E-Mail stehen dann im Store.
12. **Release-Bau:** Der Prüfstand baut nur Debug. Vor der Einreichung einmal
    Release bauen, mindestens mit Xcode 26.

## 4. Was nicht geprüft wurde

Ehrliche Liste. Nichts davon ist ein bekannter Fehler, aber nichts davon
ist belegt:

- **Kein Bau.** Auf dem Server gibt es kein Xcode und keinen
  Swift-Compiler. Keine Datei wurde kompiliert, kein Typfehler ist
  ausgeschlossen. Geprüft wurde nur: jede Swift-Datei lässt sich von einem
  Syntax-Parser (tree-sitter) ohne Fehler lesen, `project.yml` ist
  gültiges YAML, `PrivacyInfo.xcprivacy` und `Stundello.entitlements` sind
  gültige Property-Lists, jeder Text aus dem Code hat einen Eintrag in
  allen vier `Localizable.strings` mit denselben Platzhaltern.
- **Kein Lauf.** Die App wurde nie gestartet, weder im Simulator noch auf
  einem Gerät. Layout, Dynamic Type, Hell und Dunkel, VoiceOver und
  Tastatur sind ungesehen.
- **Kein Aufruf der echten API.** Der Server war von hier aus nicht
  erreichbar. Die Modelle folgen dem Quelltext der Routen in
  `src/app/api/`, sind nachsichtig gebaut (fehlende Felder, unlesbare
  Listeneinträge), aber gegen keine echte Antwort getestet. Das gilt auch
  für das Sitzungs-Cookie in `URLSession`, den PDF-Abruf und den
  Daten-Export.
- **XcodeGen** wurde nicht ausgeführt. Nach `xcodegen generate` prüfen:
  `PrivacyInfo.xcprivacy` und die vier `*.lproj` stehen unter „Copy Bundle
  Resources“, die erzeugte Info.plist enthält genau eine Berechtigung.
- **App Review** selbst ist nie vorhersagbar. Die Tabelle oben zeigt, was
  getan wurde, nicht, dass die Prüfung bestanden ist.
- **Privacy-Manifest:** Ob Xcode beim Archivieren weitere geschützte APIs
  meldet (etwa Zeitangaben von Dateien), zeigt erst der Upload-Bericht.
