# Schifta für iOS — Bauanleitung (Mac)

Die **native** Schifta-App: SwiftUI, Projekt per XcodeGen aus `project.yml`.
Sie spricht **dieselbe API wie die Web-App** (`src/app/api/`): ein Backend,
zwei Oberflächen. Kein WebView-Umschlag, alle Ansichten sind SwiftUI.

Aussehen: warme Neutraltöne (Papier `#F4F3EE` hell, warmes Anthrazit
`#141311` dunkel, nie Blaugrau), Schifta-Blau `#2545D3`, Kornblume
`#8AAFF6`, Azur `#1A8CFF` (dunkel `#5EB0FF`) für alles, was gerade läuft,
Gelb nur als kleiner Akzent. Kein Grün, kein Orange. Die runde Start-Taste
ist im Hellen Schifta-Blau, im Dunkeln hell; die eine Haupttaste je Ansicht
ist eine Kapsel in Tinte auf Papier. Karten ohne Rand und ohne Linien.
Farben und Schrift stehen in `Schifta/Design/Theme.swift`.

Was für die Einreichung bei Apple gilt, steht in **`STORE.md`**.

> **Wichtig:** Bauen, Signieren und Hochladen geht **nur auf deinem Mac** —
> auf dem Server gibt es kein Xcode. Der Code hier wurde sorgfältig von
> Hand geschrieben und geprüft, aber **nicht kompiliert**. Der erste
> Xcode-Bau ist der ehrliche Prüfstein; kleine Korrekturen dort sind
> möglich und normal.

## Voraussetzungen

1. **Apple Developer Program** (99 $/Jahr) — nötig für TestFlight & App Store.
   Für Festag hast du den Account bereits.
2. **Xcode 16 oder neuer** aus dem Mac App Store (Deployment-Target iOS 18,
   Swift-Sprachmodus 5.9). Die App nutzt keine APIs, die erst iOS 26 kennt.
3. **XcodeGen**: `brew install xcodegen`

## Schritt für Schritt

### 1. Aktuellen Stand auf den Mac holen

Der `ios/`-Ordner liegt im Schifta-Repo (`viastefan/abcde`), sobald der
große Schifta-Push durch ist:

```bash
git clone git@github.com:viastefan/abcde.git
cd abcde/ios
```

(Bei bestehender Kopie: `git pull`.)

### 2. Projekt erzeugen und öffnen

```bash
xcodegen generate
open Schifta.xcodeproj
```

Es entsteht `Schifta.xcodeproj` (wird nicht eingecheckt, jederzeit neu
erzeugbar).

### 3. Team & Signierung einstellen

1. Links das Projekt **Schifta** anklicken → Target **Schifta** → Tab
   **Signing & Capabilities**.
2. **Automatically manage signing** anhaken.
3. Bei **Team** dein Apple-Developer-Team auswählen.
4. Die Bundle-ID ist `de.schifta.app`. Falls Xcode meldet, dass sie belegt
   ist: in `project.yml` ändern, erneut `xcodegen generate` ausführen und
   hier vermerken, welche ID aktiv ist.
   **Aktive Bundle-ID: `de.schifta.app`**

### 4. App aufs eigene iPhone bringen

Der schnelle Weg (wie bei Festag, Kabel nicht nötig):

```bash
./auf-iphone.sh
```

Voraussetzung: einmal in Xcode → Window → Devices and Simulators beim
iPhone „Connect via network" einschalten. Das Skript baut, installiert nur
bei erfolgreichem Bau und startet die App auf dem iPhone.

Oder klassisch: iPhone in Xcode als Laufziel wählen → **Run** (▶, `Cmd + R`).
Falls das iPhone meckert: Einstellungen → Allgemein → VPN &
Geräteverwaltung → deinem Developer-Konto vertrauen.

### 5. TestFlight-Upload

1. In Xcode als Laufziel **Any iOS Device (arm64)** wählen.
2. Menü **Product → Archive**.
3. Im Organizer: **Distribute App → App Store Connect → Upload**.
4. In [App Store Connect](https://appstoreconnect.apple.com) die App
   anlegen (Bundle-ID `de.schifta.app`), Build erscheint nach kurzer
   Verarbeitung unter TestFlight.

## Was die App kann

Die Reiter hängen von der Rolle ab: Mitarbeit (Heute, Aufgaben, Plan, Chat,
Mehr), Leitung (Heute, Team, Objekte, Chat, Mehr), Auftraggeber (Objekte,
Eingang, Mehr).

| Ansicht | Datei | Inhalt | API |
|---|---|---|---|
| Start | `WelcomeView` | Zeichen, „Anmelden“, „Demo ansehen“ (als Leitung oder als Mitarbeiter), Datenschutz, Impressum | `POST /api/auth/demo` |
| Anmelden | `LoginView` | E-Mail, Code mit sechs Ziffern, bei neuem Konto der Name | `POST /api/auth/code/request`, `POST /api/auth/code/verify`, `GET /api/auth/me` |
| Heute (Mitarbeit) | `HomeView` | Schicht-Karte mit runder Start-Taste, Objekt wählen, laufende Uhr, Pause, Weiter, Beenden, heute Geplantes und Gearbeitetes | `GET/POST/PATCH /api/shifts`, `GET /api/schedule`, `GET /api/tasks` |
| Heute (Leitung) | `LiveView` | Wer gerade arbeitet, wer Pause hat, wer geplant ist | `GET /api/admin/overview` |
| Aufgaben | `TasksView` | Heute, noch offen, demnächst; Bereiche abhaken | `GET/PATCH /api/tasks` |
| Plan | `PlanView` | Einsätze nach Tagen | `GET /api/schedule` |
| Chat | `ChatView` | Personen, Verlauf, Senden, Nachricht melden, Person ausblenden | `GET/POST/PATCH /api/chat` |
| Eingang | `InboxView` | Hinweise lesen, archivieren, alle gelesen | `GET/PATCH /api/notifications` |
| Stundenzettel | `TimesheetView` | Monat, Summe, Schichten, PDF ansehen und teilen, Lohn | `GET /api/shifts`, `GET /api/export/pdf?kind=times`, `GET /api/wages?scope=mine` |
| Team | `TeamView` | Menschen der Firma, Tipp öffnet den Chat | `GET /api/company` |
| Objekte | `TeamView` (`SitesView`) | Objekte mit Adresse und Hinweis, Tipp öffnet Apple Karten | `GET /api/company`, `GET /api/sites` |
| Mehr | `SettingsView` | Konto, Sprache (Deutsch, Englisch, Polnisch, Russisch), Darstellung, Standort, Datenschutz, Impressum, Hilfe, Daten exportieren, Konto löschen, Abmelden, Version | `GET/POST /api/privacy`, `POST /api/auth/logout` |

## Daten

- Anmeldung per Sitzungs-Cookie (`tmax_session`), das `URLSession` führt.
  Kein Token im Code, keine Schlüssel in der App.
- Jede Liste zeigt zuerst den zuletzt geladenen Stand (`ResponseCache` in
  `Core/APIClient.swift`, Ordner Caches) und lädt dann frisch. Abmelden
  löscht ihn.
- Die Demo ist die Demo des Servers (`POST /api/auth/demo`), keine
  Beispiel-Daten im Bundle.
- Standort: nur „Beim Verwenden“, nur im Moment von Start und Ende einer
  Schicht, mit Erklärung vor der System-Frage. Ohne Erlaubnis arbeitet die
  App genauso. Keine Kamera, keine Fotos.
- Server-Basis und rechtliche Adressen stehen in `Schifta/AppConfig.swift`
  (`https://cleum.vercel.app`). Nach einem Domain-Umzug dort ändern.
- Sprachen: die deutschen Texte im Code sind die Schlüssel (`T("…")`,
  `Core/L10n.swift`), Übersetzungen in `Schifta/<sprache>.lproj/`.

## Bekannte offene Punkte

- **Nicht kompiliert, nie gestartet, nie gegen die echte API gelaufen.**
  Die vollständige Liste steht in `STORE.md`, Abschnitt 4.
- **Firma gründen, Team einladen, Einladung annehmen** gibt es in der App
  noch nicht; das läuft im Web.
- **Leitung:** Die Ansicht „Heute“ zeigt das Team. Eine eigene Schicht
  startet die Leitung zurzeit im Web.
- **Push:** nicht enthalten (kein `aps-environment` in den Entitlements).
- **Melden im Chat** läuft per Mail, weil die API keine Melde-Route hat.
- **App-Icon und Zeichen** stammen aus `public/brand/` der Web-App
  (`Assets.xcassets/AppIcon.appiconset`, `BrandMark.imageset`).
- Vor dem Store-Start: Bildschirmfotos (6,9 Zoll) aufnehmen, Übersetzungen
  gegenlesen lassen.
