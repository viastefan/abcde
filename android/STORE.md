# Stundello für Android: Google Play

Stand: 26.12.2026. Dieses Dokument beschreibt, was die App wirklich tut, und was davon in die
Play Console gehört. Am Ende steht ehrlich, was nicht geprüft werden konnte.

## 1. Eckdaten

| | |
|---|---|
| App-Name | Stundello |
| Paketname (applicationId) | `de.stundello.app` (Debug: `de.stundello.app.debug`) |
| minSdk / targetSdk / compileSdk | 26 / 36 / 36 (36 ist seit 31.08.2026 Pflicht für neue Apps) |
| Version | 1.0.0 (versionCode 1) |
| Kategorie | Büro / Produktivität (Vorschlag: „Business“) |
| Sprachen | Deutsch (Standard), Englisch, Polnisch, Russisch |
| Datenschutzerklärung | https://www.stundello.de/datenschutz |
| Konto löschen (Web) | https://www.stundello.de/konto-loeschen |
| Support-Adresse | dirnbergerstefan8@gmail.com (aus dem Impressum der Web-App) |
| Store-Texte und Bilder | `android/store/` |
| Werbung | keine |
| In-App-Käufe | keine |

## 2. Berechtigungen

| Berechtigung | Wozu | Wann |
|---|---|---|
| `INTERNET` | Verbindung zum Stundello-Server | immer |
| `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` | ein einzelner Standort beim Start und beim Ende einer Schicht, dazu beim Rundgang und im Marktplatz, wenn man ihn dort nutzt | nur im Vordergrund, nur nach eigener Erklär-Seite und Zustimmung |
| `RECORD_AUDIO` | Sprachnachricht im Chat aufnehmen (seit 22.12.2026) | nur im Vordergrund, gefragt beim ersten Antippen des Mikrofons; ohne Erlaubnis geht alles andere weiter |

Im Formular „Datensicherheit" steht darum „Audio: Sprachaufnahmen" (Abschnitt 3), die Datenschutzerklärung nennt die
Sprachnachrichten seit 26.12.2026.

Nicht angefordert: Hintergrund-Standort, Kamera, Medien/Speicher, Kontakte, Benachrichtigungen,
exakte Alarme, `QUERY_ALL_PACKAGES`. Fotos kommen über die Foto-Auswahl von Android (`PickVisualMedia`) oder
die Kamera-App des Handys (`ACTION_IMAGE_CAPTURE`), beides ohne eigene Rechte.

## 3. Datensicherheit (Formular „Data safety“)

Grundlage sind die echten Datenflüsse der App (`core/ApiClient.kt`) und der API-Routen in `src/app/api/`.

**Werden Daten erhoben oder geteilt?** Ja, erhoben. **Geteilt** im Sinne von Google (Weitergabe an Dritte
zu deren eigenen Zwecken): nein. Die App enthält keine Werbe-, Analyse- oder Absturz-SDKs. Der Server
läuft bei einem Hoster und verschickt Anmelde-Codes per E-Mail. Für freie Antworten von Nello geht die Frage mit
den nötigen Firmendaten an Anthropic (USA), nur nach eigener Zustimmung in der App; das sind Auftragsverarbeiter
(„service providers“), die nach Googles Definition nicht als „Teilen“ zählen. Bitte gegen die
Datenschutzerklärung prüfen (siehe Abschnitt 11).

**Verschlüsselung bei der Übertragung:** Ja (nur HTTPS, Klartext ist technisch gesperrt).
**Löschung anfordern:** Ja (in der App und per Web-Link).

| Datenart (Play-Kategorie) | Was genau | Erhoben | Pflicht? | Zweck |
|---|---|---|---|---|
| Persönliche Daten → E-Mail-Adresse | Anmeldung per Code | ja | Pflicht | App-Funktion, Kontoverwaltung |
| Persönliche Daten → Name | Anzeigename im Team | ja | Pflicht | App-Funktion |
| Standort → Genauer Standort | ein Punkt bei Schichtstart, Schichtende und auf Wunsch beim Rundgang (Breite, Länge, Genauigkeit) | ja | freiwillig | App-Funktion (Nachweis des Einsatzorts für die Firma) |
| Standort → Ungefährer Standort | wie oben, wenn nur „ungefähr“ erlaubt wird | ja | freiwillig | App-Funktion |
| Nachrichten → Andere In-App-Nachrichten | Chat-Nachrichten im Team | ja | freiwillig | App-Funktion |
| Fotos und Videos → Fotos, Videos | Anhänge im Chat, Fotos zu Objekt, Gerät, Kontrolle, Schaden, Profilbild | ja | freiwillig | App-Funktion |
| Dateien und Dokumente | Anhänge im Chat, Dokumente und Krankmeldungen, die jemand selbst hochlädt | ja | freiwillig | App-Funktion |
| Finanzdaten → Andere Finanzdaten | Stundenlohn, Verdienst, Vertrag und Rechnungen der Firma | ja | Pflicht, wenn die Firma es nutzt | App-Funktion |
| Gesundheit → Gesundheitsdaten | dass jemand krank ist und von wann bis wann; Foto der Krankmeldung, wenn selbst hochgeladen; bei einer Unfallmeldung Verletzung und Versorgung. Geht nie an ein Sprachmodell: Nello liest Unfälle und Krankmeldungen mit festen Regeln auf unserem Server | ja | freiwillig | App-Funktion |
| Audio → Sprachaufnahmen | Sprachnachrichten im Chat | ja | freiwillig | App-Funktion |
| Persönliche Daten → Adresse, weitere Angaben | nur im Marktplatz und nur, wer dort Aufträge annimmt: Anschrift, Geburtsdatum, Gewerbe, Steuernummer, Versicherung | ja | freiwillig | App-Funktion (Auftrag und Rechnung zwischen Betrieb und Selbstständigen) |
| App-Aktivität → Andere Aktionen | Abnahme von Aufgaben mit Sternen, Bewertungen im Marktplatz, Punkte | ja | freiwillig | App-Funktion |
| Nachrichten → Andere In-App-Nachrichten | Fragen an Nello, dazu Anhänge; mit Zustimmung an ein Sprachmodell von Anthropic | ja | freiwillig | App-Funktion |
| App-Aktivität → Andere von Nutzern erstellte Inhalte | Arbeitszeiten (Start, Pausen, Ende), Notiz und Zustand am Schichtende, abgehakte Aufgaben | ja | Pflicht für die Kernfunktion | App-Funktion |

Nicht erhoben: Zahlungsdaten, Kontakte, Kalender des Handys, Web-Verlauf, Geräte-IDs oder Werbe-ID,
Diagnose- und Absturzdaten.

Alle Daten sind mit dem Konto verknüpft („linked to the user“). Nichts davon dient Werbung oder Tracking.

**Auf dem Gerät gespeichert:** das Sitzungs-Cookie (AES-GCM mit einem Schlüssel aus dem Android Keystore),
ein Zwischenspeicher der zuletzt geladenen Listen (`files/state/*.json`, privat), Einstellungen
(Darstellung, Standort-Wahl). Geräte-Backup ist aus (`allowBackup=false`, dazu Ausschluss-Regeln).
Abmelden und Konto löschen leeren Cookie, Zwischenspeicher, Chat-Fotos und die Daten der eingebetteten Bereiche.

## 4. Standort: Offenlegung („Prominent disclosure“)

- Die App fragt den Standort **nie** beim Start ab. Erst beim ersten Tipp auf „Schicht starten“ erscheint
  eine eigene, bildschirmfüllende Erklär-Seite (`ui/home/LocationGate.kt`): was erfasst wird (genau zweimal,
  Start und Ende), wozu (Nachweis für die Firma), wer es sieht (die Person selbst und die Leitung der Firma),
  was nie passiert (Hintergrund, Verlauf, Werbung). Erst nach „Standort erlauben“ kommt der System-Dialog.
- „Ohne Standort fortfahren“ ist gleichwertig sichtbar; die Schicht startet dann ohne Standort.
  Alles andere funktioniert unverändert.
- Unter Mehr → Standort lässt sich die Wahl jederzeit ändern.
- Kein Hintergrund-Standort, darum ist das Formular „Standortberechtigungen im Hintergrund“ nicht nötig.

Text für die Play Console (Feld zur Standort-Nutzung, falls gefragt):
„Stundello erfasst den Standort nur in dem Moment, in dem eine Schicht gestartet oder beendet wird, und nur,
während die App geöffnet ist. Der Standort wird mit der Schicht gespeichert, damit die Firma sieht, dass
Start und Ende am Einsatzort waren. Die Freigabe ist freiwillig.“

## 5. Konto löschen

- **In der App:** Mehr → Konto löschen. Die Seite sagt, was gelöscht wird und was bei der Firma bleibt
  (Arbeitszeiten, gesetzliche Aufbewahrung), verlangt die eigene E-Mail-Adresse zur Bestätigung, ruft
  `POST /api/privacy {action:"deleteAccount"}` auf und meldet danach ab.
- **Im Web (ohne App):** https://www.stundello.de/konto-loeschen (dieser Link gehört in das Feld
  „URL zum Löschen des Kontos“ der Play Console; er steht auch in der App).
- Wer eine Firma besitzt, kann das Konto nicht löschen, solange die Firma besteht (der Server antwortet
  mit einer Erklärung, die App zeigt sie). Für die Play Console: als „Daten, die aufbewahrt werden“
  angeben: Arbeitszeiten bei der Firma wegen gesetzlicher Aufbewahrung.
- **Demo-Sitzung:** das gemeinsame Demo-Konto wird nicht gelöscht. Die Seite erklärt das und zeigt, wie
  das Löschen in einem echten Konto abläuft. Prüfer bitte darauf hinweisen (siehe Abschnitt 8).

## 6. Inhalte von Nutzern (Chat)

Der Chat läuft nur innerhalb einer Firma, zwischen Menschen, die dort eingeladen wurden (kein offener
Bereich, keine Fremden). Alles, was Google für Inhalte von Nutzern verlangt, ist in der App:

- **Regeln vor der ersten Nachricht:** ohne „Einverstanden“ gibt es kein Eingabefeld.
- **Melden:** lange auf eine Nachricht drücken, Grund wählen. Die Leitung entscheidet in der App, geht es um
  die einzige Leitung, bekommt es der Stundello-Support (`POST /api/chat/safety`).
- **Blockieren:** lange auf eine Nachricht drücken. Wirkt in beide Richtungen, in Gruppen verschwindet die Person.
- **Entfernen:** die Leitung löscht gemeldete Nachrichten für alle.

**Marktplatz:** Hier treffen sich Menschen aus verschiedenen Betrieben. Darum gibt es auch dort beides: Jeder Auftrag und
jede Person lässt sich melden (Meldung geht an das Stundello-Team, nicht an die gemeldete Seite) und blockieren (wirkt in beide
Richtungen: Aufträge, Leute und Nachrichten verschwinden, Schreiben ist gesperrt). Code: `lib/market-safety.ts`,
`api/market` (`report`, `block`), `components/MarketView.tsx`, in der App als eingebetteter Bereich.

Bei der Einstufung „Nutzer können miteinander kommunizieren: ja“ angeben.

## 6a. Antworten der KI (Nello)

Google verlangt bei KI-Inhalten einen Weg zum Melden in der App:

- **Zustimmung vorab:** eigene Karte, nennt Anthropic als Empfänger. „Nicht jetzt“ lässt Nello mit festen Regeln antworten. Unter Mehr → Nello und KI jederzeit änderbar.
- **Antwort melden:** unter jeder Antwort (`POST /api/ai/report`), landet beim Support.
- **Nichts ohne Ja:** Nello schlägt Änderungen nur vor, ausgeführt wird erst nach dem Antippen.

Im Formular „KI-generierte Inhalte“ angeben: ja, Text, mit Meldeweg.

## 7. Einstufung, Zielgruppe, Erklärungen

- **Zielgruppe:** 18 Jahre und älter (Beschäftigte und Leitung von Reinigungsfirmen). Nicht für Kinder,
  keine Kinder-Inhalte; „Spricht die App Kinder an?“ → Nein.
- **Inhaltseinstufung (IARC-Fragebogen):** Kategorie „Dienstprogramm, Produktivität, Kommunikation“.
  Gewalt, Sexualität, Sprache, Drogen, Glücksspiel: nein. Nutzer-Interaktion: ja (Chat im Team).
  Standort wird geteilt: ja (mit der eigenen Firma). Käufe: nein. Erwartet: USK 0 / PEGI 3.
- **Werbung:** nein. **Nachrichten-App:** nein. **Gesundheit, Finanzen, Behörde, VPN:** nein.
- **Preise:** Die App zeigt keine Preise, keine Upgrade-Tasten und keine Links zu Käufen im Web.
  Unter Mehr steht nur: „Der Tarif deiner Firma wird von der Firmenleitung verwaltet.“

## 8. App-Zugriff für die Prüfung („App access“)

„Alle Funktionen sind ohne besondere Zugangsdaten verfügbar“ trifft zu, mit dieser Anleitung:

> Auf der Startseite „Demo ansehen“ tippen, dann „Als Mitarbeiter ansehen“ (Zeiterfassung, Aufgaben, Plan,
> Chat, Eingang) oder „Als Leitung ansehen“ (zusätzlich Übersicht, Team, Objekte). Es ist kein Konto und
> kein Code nötig. Die Demo arbeitet mit Beispieldaten. Die echte Anmeldung läuft über einen Code per
> E-Mail. Konto löschen: Mehr → Konto löschen; im Demo-Konto wird der Ablauf erklärt, aber das gemeinsame
> Demo-Konto bleibt bestehen. Standort: wird nur beim Tipp auf „Schicht starten“ bzw. „Beenden“ abgefragt.

Die Anleitung auf Englisch einreichen (die Prüfer lesen Englisch):

> Tap “View demo” on the first screen, then “View as employee” or “View as manager”. No account or code is
> needed; the demo uses sample data. Real sign-in uses a one-time code sent by email. Account deletion:
> More → Delete account (in the shared demo account the flow is explained but the account is kept).
> Location is requested only when tapping “Start shift”, after an in-app disclosure screen.

## 9. Signieren und Hochladen

1. Android Studio öffnen, **Open**, den Ordner `android/` wählen und warten, bis unten nichts mehr lädt.
2. **Build → Generate Signed App Bundle or APK → Android App Bundle → Create new…** Speicherort: Dokumente,
   Name `stundello-upload.jks`, Alias `stundello`, Passwort frei wählen. **Datei und Passwort sichern** (Passwort-Manager).
   Nie ins Repository.
3. **Next → release → Create.** Das Ergebnis liegt in `android/app/release/app-release.aab`.
   Für jede weitere Fassung vorher `versionCode` in `app/build.gradle.kts` um 1 erhöhen.
4. **Play Console:** App anlegen, **Play App Signing** annehmen (Google hält den App-Schlüssel, der eigene
   Schlüssel ist nur der Upload-Schlüssel), das AAB in einen Test-Track laden.
5. Vor dem ersten Upload: Release-Build auf einem echten Gerät durchspielen (Anmeldung, Schicht mit und ohne
   Standort, PDF, Sprache wechseln, Konto löschen), weil R8 Fehler erst dort zeigt.
6. **Unser Weg: Organisationskonto** (Entwicklername „Forma SI", D-U-N-S-Nummer vorhanden). Damit entfällt der geschlossene Test.
   Nur zur Erinnerung: **Neue private Entwicklerkonten** (nach dem 13.11.2023 angelegt): vor der Freigabe für die Produktion
   verlangt Google einen **geschlossenen Test mit mindestens 12 Testern, die 14 Tage am Stück** angemeldet
   sind. Erst danach lässt sich der Produktionszugang beantragen. Für Organisationskonten gilt das nicht.
7. Für die Store-Seite nötig: Icon (`store/icon-512.png`), Feature-Grafik (`store/feature-1024x500.png`), Bilder (`store/bilder/`),
   Texte (`store/texte.md`). In Texten und Bildern kein Grün, kein Orange, die verbotenen Wörter aus
   `AGENTS.md` meiden.

## 10. Richtlinie → Datei

| Anforderung | Umsetzung |
|---|---|
| Ziel-API 36 | `app/build.gradle.kts` (`targetSdk = 36`) |
| Nur genutzte Berechtigungen | `app/src/main/AndroidManifest.xml` |
| Kein Hintergrund-Standort, keine exakten Alarme, kein `QUERY_ALL_PACKAGES` | `AndroidManifest.xml` (`<queries>` nur für https, PDF, mailto) |
| Standort-Offenlegung vor dem System-Dialog, App ohne Standort voll nutzbar | `ui/home/LocationGate.kt`, `core/LocationProvider.kt`, Texte `location_*` |
| Konto löschen in der App | `ui/settings/SettingsPage.kt` (`DeleteAccountSheet`), `MainViewModel.deleteAccount`, `ApiClient.deleteAccount` |
| Konto löschen per Web-Link | `ui/Intents.kt` (`DELETE_URL`), Zeile im Löschen-Sheet |
| Datenschutz vor der Anmeldung und in den Einstellungen | `ui/auth/AuthFlow.kt` (Startseite), `ui/settings/SettingsPage.kt` |
| Daten-Export | `ui/settings/SettingsPage.kt`, `ApiClient.exportMyData`, FileProvider |
| Keine Preise, keine Kauf-Links | `SettingsPage.kt` (nur Text `plan_managed`) |
| Chat: Regeln, Melden, Blockieren, Entfernen | `ui/chat/ChatParts.kt`, `ui/chat/ChatScreens.kt`, `lib/chat-safety.ts` |
| Eingebettete Bereiche nur von der eigenen Adresse, fremde Links im Browser | `ui/web/WebArea.kt` |
| Kein Geräte-Backup der Sitzung | `AndroidManifest.xml` (`allowBackup=false`), `res/xml/data_extraction_rules.xml`, `backup_rules.xml` |
| Kein Klartext-Verkehr | `res/xml/network_security_config.xml`, `usesCleartextTraffic=false` |
| Sitzung verschlüsselt gespeichert | `core/SessionStore.kt` |
| R8 mit Regeln für die Serialisierung | `app/build.gradle.kts` (release), `app/proguard-rules.pro` |
| Dateien teilen ohne Speicher-Rechte | FileProvider (`res/xml/file_paths.xml`, `ui/Intents.kt`) |
| Sprache pro App | `res/xml/locales_config.xml`, `AppLocalesMetadataHolderService`, `SettingsPage.kt` |
| Edge-to-edge (Pflicht ab API 35) | `MainActivity.kt` (`enableEdgeToEdge`), Insets in `ui/components/Components.kt` und `ui/Root.kt` |
| Barrierefreiheit: Schriftgröße des Geräts, Beschreibungen für Zeichen-Tasten | `ui/theme/Theme.kt` (sp), `contentDescription` in den Ansichten |

## 11. Geprüft und nicht geprüft

**Geprüft bei jeder Änderung** (GitHub, `.github/workflows/android.yml`):

- Debug- und Release-Build mit R8, Lint ohne Fehler.
- Die verkleinerte Fassung (R8, wie im Store) startet im Emulator und meldet sich in der Demo an (`.github/smoke.py`).
- `RundgangTest.kt` bedient die App im Emulator auf Android 8, 11, 14 und 16 mit dem Demo-Konto gegen den
  echten Server: Schicht starten, Pause, weiter, beenden, drehen, alle Reiter, Chat mit Regeln, alle Bereiche,
  abmelden. Bilder davon liegen auf dem Zweig `pruefstand`.

**Noch nicht geprüft:**

- Ein echtes Handy, besonders Samsung, Xiaomi und Huawei. Vor dem Einreichen einmal den Release-Build auf
  mindestens zwei Geräten durchgehen (Standort, Kamera, PDF öffnen).
- TalkBack und sehr große Schrift von Hand.
- Polnische und russische Texte sind nicht von Muttersprachlern gelesen.
- Push gibt es auf Android noch nicht (braucht ein Firebase-Projekt von Stefan).
- Die Datenschutzerklärung muss ein Mensch gegen Abschnitt 3 lesen.
- Die Angaben für den Marktplatz (Steuernummer, Geburtsdatum) einmal mit dem Formular „Datensicherheit" vergleichen, so wie es die
  Play Console am Tag des Einreichens fragt.
