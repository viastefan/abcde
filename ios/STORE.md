# Stundello für iOS: App Store Connect und App Review

Stand: 28. Dezember 2026. Dieses Dokument sagt, was in App Store Connect
einzutragen ist, welche Richtlinie durch welche Datei erfüllt wird und was
noch niemand geprüft hat. Der Prüfstand
(`.github/workflows/ios.yml`) baut die App bei jeder Änderung auf `main` und
fotografiert einzelne Szenen im Simulator.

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
| Support-URL | https://stundello.de/impressum (Kontakt: info@stundello.com) |
| Marketing-URL | https://stundello.de (freiwillig) |
| Urheberrecht | Name des Anbieters laut Impressum |

Vor der Einreichung prüfen: Beide Adressen müssen ohne Anmeldung erreichbar
sein. Zieht die Web-App auf eine eigene Domain um, die drei Adressen in
`Stundello/AppConfig.swift` und hier anpassen.

### Beschreibung

Der Hinweis auf das Sprachmodell steht dezent am Schluss. In der App fragt Nello weiterhin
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
> Stundello nutzt ihn beim Start und Ende einer Schicht, und nur wenn du zustimmst. Live teilst du ihn nur, wenn du das bei einer Schicht selbst einschaltest. Nie im Hintergrund.
>
> Deutsch, Englisch, Polnisch und Russisch. Ohne Werbung. Zum Ausprobieren gibt es eine Demo ohne Konto.
>
> Nello, dein Assistent, nutzt nur mit deiner Erlaubnis ein Sprachmodell von Anthropic in den USA. Mehr dazu: stundello.de/datenschutz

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
> Stundello uses it at the start and end of a shift, and only if you agree. You share it live only if you turn that on for a shift yourself. Never in the background.
>
> German, English, Polish and Russian. No ads. Try the demo without an account.
>
> Nello, your assistant, uses a language model from Anthropic in the USA, only with your permission. More: stundello.de/datenschutz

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

Stand 28.12.2026. Die App spricht mit der eigenen API; Nello gibt Fragen nur mit
Erlaubnis an ein Sprachmodell weiter (Vercel, Anthropic). Karten kommen von
Apple und Google. Kein Werbe- oder Analyse-SDK:

Tracking: **Nein**. Daten werden erhoben: **Ja**, und zwar:

| Datentyp | Was genau | Mit der Person verknüpft | Tracking | Zweck |
|---|---|---|---|---|
| Kontaktinformationen: E-Mail-Adresse | Anmeldung per Code | Ja | Nein | App-Funktionalität |
| Kontaktinformationen: Name | Name im Konto, sichtbar im Team | Ja | Nein | App-Funktionalität |
| Kontaktinformationen: Telefonnummer | freiwillig im Profil, sichtbar im Team | Ja | Nein | App-Funktionalität |
| Gesundheit und Fitness: Gesundheit | Foto des Krankenscheins, nur wenn die Firma es verlangt | Ja | Nein | App-Funktionalität |
| Andere Daten | Lohndaten für die eigene Firma, etwa Krankenkasse und Versicherungsnummer | Ja | Nein | App-Funktionalität |
| Kontaktinformationen: Physische Adresse | Anschrift: Freischalten im Marktplatz, Lohndaten für die eigene Firma | Ja | Nein | App-Funktionalität |
| Standort: Genauer Standort | Start und Ende einer Schicht, Live-Standort nur nach eigenem Einschalten und bei offener App | Ja | Nein | App-Funktionalität |
| Nutzerinhalte: Andere Nutzerinhalte | Chat-Nachrichten, abgehakte Aufgaben, Arbeitszeiten | Ja | Nein | App-Funktionalität |
| Standort: Ungefährer Standort | Marktplatz schätzt die Stadt aus der IP-Adresse | Ja | Nein | App-Funktionalität |
| Nutzerinhalte: Fotos oder Videos | Profilbild, Rundgang, Chat, Belege, Geräte | Ja | Nein | App-Funktionalität |
| Nutzerinhalte: E-Mails oder Textnachrichten | Chat im Team und zu Aufträgen | Ja | Nein | App-Funktionalität |
| Nutzerinhalte: Audiodaten | Gespräch mit Nello, Apple wandelt es in Text um, keine Speicherung | Ja | Nein | App-Funktionalität |
| Finanzdaten: Andere Finanzdaten | Stundenlohn, Verdienst, Wunschlohn, IBAN und Steuer-ID für die Lohnabrechnung; im Marktplatz Steuernummer und Steuer-ID, nur zum Freischalten | Ja | Nein | App-Funktionalität |
| Kennungen: Geräte-ID | Push-Kennung von Apple, sobald Push eingeschaltet ist | Ja | Nein | App-Funktionalität |
| Kennungen: Nutzer-ID | Konto und Sitzung (Cookie) | Ja | Nein | App-Funktionalität |

Nicht erhoben: Kontakte, Suchverlauf, Nutzungsdaten für Analyse, Diagnosedaten.
Eine Krankmeldung enthält den Zeitraum und, wenn die Firma es verlangt, ein Foto des Scheins. Dasselbe steht in
`Stundello/PrivacyInfo.xcprivacy`; beide müssen übereinstimmen.

### Hinweise für die Prüfung („App Review Information“)

Anmeldung erforderlich: Ja. Kein Passwort nötig. Text für das Feld
„Notes“ (auf Englisch einreichen):

> Stundello is a time tracking and shift planning app for cleaning
> companies. Accounts sign in with a one-time code sent by email; there is
> no password. Sign in with Apple and Google are also available.
>
> To review without an account: on the first screen tap "Demo ansehen"
> ("View demo") and choose "Als Leitung" (manager) or "Als Putzfee"
> (team member). This opens a sample company with sample data.
>
> Account deletion: tab "Mehr" (More) > "Konto löschen" (Delete account).
> In the demo the flow is shown, but nothing is deleted; in a real account
> the same screen deletes the account (confirmation with the account's
> email address).
>
> Location is used when a shift is started or ended (When In Use). A team
> member can also choose to share their live position during a shift; this
> is off by default, asked for each shift, and works only while the app is
> open. The app works fully if location is denied. There is no background
> location.
>
> The team chat is private to members of one company. A message can be
> reported by long-pressing it ("Nachricht melden"), and a person can be
> blocked ("Blockieren"). Reports are handled within 24 hours.
>
> The marketplace (beta) lets cleaning companies offer real-world cleaning
> jobs to self-employed cleaners. Profiles and jobs can be reported and
> blocked. The app takes no payment for these jobs; they are paid directly
> between the two businesses.
>
> The app has no purchases. Plans are handled by the company owner outside
> the app; the app shows no prices and no links to purchases.

Demo-Konto-Felder (Benutzername, Passwort): leer lassen bzw. „not
required, see notes“. Kontaktdaten der Prüfung: Name, Telefon und E-Mail
des Anbieters.

Die Zusage „innerhalb von 24 Stunden“ in den Hinweisen ist eine Zusage an
Apple: Meldungen an info@stundello.com müssen dann auch wirklich
so schnell bearbeitet werden. Sonst den Satz anpassen.

## 2. Richtlinien und die Datei, die sie erfüllt

| Richtlinie | Anforderung | Erfüllt durch |
|---|---|---|
| 5.1.1(v) | Konto in der App löschen | `Stundello/Views/SettingsView.swift` (`DeleteAccountSheet`): Mehr, Deine Daten, „Konto löschen“, Bestätigung mit der eigenen E-Mail, `POST /api/privacy` mit `action: "deleteAccount"`, danach Abmeldung (`AppState.leaveAfterDeletion`). Wer eine Firma führt, stellt einen Antrag mit 30 Tagen Frist; Stand und „Antrag zurücknehmen“ stehen in derselben Ansicht |
| 5.1.1(i) | Datenschutzerklärung in der App und vor der Anmeldung | `WelcomeView.swift` (Links Datenschutz und Impressum auf dem ersten Bildschirm), `LoginView.swift` („Datenschutz lesen“), `SettingsView.swift` (Rechtliches und Hilfe) |
| 5.1.1(ii), 5.1.2 | Nur erklärte Berechtigungen, Funktion auch ohne | `project.yml`: einzig `NSLocationWhenInUseUsageDescription`, übersetzt in `*.lproj/InfoPlist.strings`. Erklärung vor der System-Frage: `LocationIntroSheet` in `HomeView.swift`. Einwilligung vor dem Sprachmodell: `NelloConsent.swift`. Ohne Erlaubnis startet die Schicht ohne Standort (`AppState.startShift`). Kamera, Mikrofon und Spracherkennung fragt das System erst beim ersten Benutzen. Keine Kontakte |
| 5.1.1 Datenexport | Auskunft über eigene Daten | `SettingsView.swift`: „Meine Daten exportieren“, `POST /api/privacy` mit `action: "export"`, Datei zum Teilen |
| Privacy-Manifest | Datentypen und Gründe für geschützte APIs | `Stundello/PrivacyInfo.xcprivacy`: Tracking aus, dieselben Datentypen wie oben, `NSPrivacyAccessedAPICategoryUserDefaults` mit Grund `CA92.1` (Sprache, Darstellung, Demo-Merker, ausgeblendete Personen) |
| Export | Keine eigene Verschlüsselung | `project.yml`: `ITSAppUsesNonExemptEncryption: false` |
| 3.1.1, 3.1.3 | Keine Käufe am System vorbei | Die App verkauft nichts, zeigt keine Preise und sagt nicht, wo man den Tarif wechselt oder kauft (seit 28.12.2026 auch nicht mehr bei den Räumen und in der Planung). Den Namen des Tarifs zeigt sie (`TarifTag`, `MyPlanCard`, „Ab Plus dabei“). Näheres in Abschnitt 3, Punkte 8 und 9 |
| 4.2 | Echte native App | Alle Ansichten sind SwiftUI (`Stundello/Views/`), nur die Karte im Marktplatz ist eingebettet (`MarketMap.swift`). Datenschutz und Impressum öffnen sich im Browser des Systems |
| 4.8 | Anmeldung mit Drittanbietern | Neben dem E-Mail-Code gibt es Google (`GoogleSignIn.swift`) und „Mit Apple anmelden“ (`AppleSignInKey.swift`, `lib/apple-app.ts`). Im Bau für den App Store erscheint Google nur zusammen mit Apple. Eingeschaltet, sobald `APPLE_TEAM_ID`, `APPLE_KEY_ID` und `APPLE_PRIVATE_KEY` in Vercel stehen. Beim Löschen des Kontos wird der Zugang bei Apple widerrufen; löscht das Team ein Inhaber-Konto von Hand, vorher `forgetApple` aufrufen |
| 1.2 | Nutzergenerierte Inhalte | `ChatView.swift`: langes Drücken auf eine fremde Nachricht, „Nachricht melden“ mit Grund, „Blockieren“ (`ChatSafety.swift`), Kontakt unter Mehr, Hilfe und Kontakt. Im Marktplatz lassen sich Personen und Aufträge melden und blockieren (`MarketSheets.swift`). Der Chat ist nicht öffentlich, nur Menschen derselben Firma |
| 2.5.4 | Hintergrund-Dienste | Keine `UIBackgroundModes` in `project.yml`, leere Entitlements (`Stundello.entitlements`), Standort nur „Beim Verwenden“ |
| 2.1 | Vollständigkeit, Demo-Zugang | „Demo ansehen“ auf dem ersten Bildschirm (`WelcomeView.swift`, `POST /api/auth/demo`), keine Platzhalter-Ansichten |
| 2.3.3, 2.3.7 | Bildschirmfotos und Name | Name „Stundello“; Bildschirmfotos müssen aus der gebauten App stammen (noch offen) |
| 5.1.1(iv) | Zugang ohne Zwang zur Erlaubnis | Ablehnen des Standorts ändert nichts an der Funktion |

## 3. Offene Punkte vor der Einreichung

1. **Chat (Richtlinie 1.2), seit 16.12.2026 gebaut:** Regeln vor der ersten
   Nachricht, Melden mit Grund an die Leitung (über die einzige Leitung an
   das Stundello-Team), Entfernen für alle, Blockieren auf dem Server.
   Noch am Gerät prüfen. Meldungen an info@stundello.com müssen innerhalb
   von 24 Stunden beantwortet werden, dafür braucht es ein gelesenes Postfach.
2. **Konto löschen in der Demo:** erledigt, der Server lehnt es ab.
3. **Neues Konto ohne Firma:** Firma anlegen (`OwnCompanySheet.swift`) und
   Einladungen annehmen (`InvitationSheet.swift`) gibt es inzwischen in der
   App. Vor der Einreichung am Gerät einmal mit frischem Konto durchspielen.
4. **Fehlertexte der API** kommen immer auf Deutsch, auch wenn die App auf
   Englisch, Polnisch oder Russisch steht.
5. **Bildschirmfotos** (iPhone und iPad) aus der gebauten App aufnehmen.
6. **App-Icon:** `icon-1024.png` stammt aus `public/brand/` der Web-App,
   ohne Transparenz. Am Gerät ansehen.
7. **Übersetzungen** (Englisch, Polnisch, Russisch) wurden ohne
   Muttersprachler geschrieben; vor dem Start gegenlesen lassen.
8. **Tarif und Regel 3.1.1, erledigt am 28.12.2026:** Plus und Ultra gibt es nur
   noch für Firmen (PR 11). Die Inhaberin bucht im Web, das Team ist
   automatisch dabei, niemand bucht für sich allein. Darauf stützen wir uns
   bei der Ausnahme 3.1.3(c): Anderswo an Firmen für ihre Beschäftigten
   verkaufte Tarife darf die App freischalten. Ob Apple das so sieht,
   entscheidet erst die Prüfung. In der App weiter keinen Hinweis geben, wo
   man bucht: In der EU gilt schon ein Hinweis ohne Link als Angebot und
   braucht Apples Berechtigung „StoreKit External Purchases or Offers
   Entitlement“, die wir nicht haben.
9. **„Leitung um Plus bitten“, erledigt am 28.12.2026:** aus der iPhone-App
   genommen, im Web gibt es die Taste weiter. Die Mitteilung an die Leitung
   erscheint auch in der iPhone-App, sagt aber nicht mehr, dass oder wo man
   bucht (`api/me/plan`). So soll es bleiben.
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
12. **Release-Bau:** Von Hand gestartet baut der Prüfstand auch Release (für den
    Simulator, ohne Signatur). Der Bau zum Hochladen entsteht in Xcode 26.

## 4. Was nicht geprüft wurde

- **Kein signierter Bau** und kein Hochladen zu Apple.
- **„Mit Apple anmelden“** lief nie gegen das echte Apple.
- **iPad:** nie angesehen, der Prüfstand fotografiert nur ein iPhone.
- **App Review** ist nie vorhersagbar. Die Tabelle zeigt, was getan wurde,
  nicht, dass die Prüfung bestanden ist.
- **Privacy-Manifest:** Ob Xcode weitere geschützte APIs meldet, zeigt erst
  der Bericht nach dem Hochladen.

## Tarif buchen aus der App (Stand 31.12.2026, nicht anwaltlich geprüft)

Frage von Stefan (31.12.2026, 05:00): Gilt ein im Web über Stripe gebuchter Tarif auch in der App, und geht es billiger als über den Store?

- **Neu am 31.12.2026, 12:04: kaufen über den App Store.** Fertig gebaut, wartet auf die Produkte in App Store Connect. Alles dazu: `docs/app-store-tarife.md`. Mit Produkten braucht die App im Store keinen Verweis zum Bezahlen im Web.
- **Ja, er gilt in der App.** Der Tarif hängt an der Firma auf dem Server, nicht am Gerät. Die App liest ihn mit `api/company`.
- **Was der Store kostet (EU, laut Apple, Mitteilung vom 18.08.2026, gültig seit 01.10.2026):** Kauf in der App 26 % (15 % im Programm für kleine Firmen), eigene Bezahlung in der App 20 % (10 %), Verweis aus der App auf die Bezahlseite im Web 15 % (10 %). Über die Website ohne Verweis aus der App: nur die Gebühr von Stripe (laut Stripe 1,5 % + 0,25 € für Standardkarten aus dem EWR, 2,8 % + 0,25 € für Premiumkarten).
- **Gebaut:** `Views/PlanBooking.swift`. Die Inhaberin sieht in „Mehr" die Zeile „Tarif", wählt Plus oder Ultra, monatlich oder jährlich, und bezahlt im Browser über Stripe (`GET`/`PATCH api/company/tarif`, gibt es schon live). Zurück in der App ist die Firma freigeschaltet.
- **Schalter:** `AppConfig.planBooking`. In Bauten aus Xcode an, in Bauten für den Store aus. Vor dem Einschalten im Store braucht es Apples Bedingungen für Verweise zum Kauf im Web (Stefans Entwickler-Konto) und Apples Abfrage vor dem Sprung (`ExternalPurchaseLink` aus StoreKit) samt Meldung der Umsätze an Apple. Ohne das bleibt die App bei Abschnitt 3, Punkt 8 (kein Preis, kein Hinweis) und stützt sich auf 3.1.3(c).
- **Kauf in der App (StoreKit) ist nicht gebaut.** Unser Preis rechnet je Mitarbeiter mit Mindestpreis; ein Abo im Store hat einen festen Preis. Dafür bräuchte es feste Pakete (z. B. „Plus bis 3", „Plus bis 5") als Produkte in App Store Connect, einen Server-Weg, der Apples Kaufbelege prüft, und eine Entscheidung, was passiert, wenn eine Firma im Web und im Store zugleich bucht. Produkte, Verträge und Schlüssel sind Stefans Hand.
