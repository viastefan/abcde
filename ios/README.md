# Stundello für iOS — Bauanleitung (Mac)

Die **native** Stundello-App: SwiftUI, Projekt per XcodeGen aus `project.yml`
(gleiches Muster wie bei Festag und Myulo). Sie spricht **dieselbe API wie
die Web-App** (`src/app/api/`) — ein Backend, zwei Oberflächen. Kein
WebView-Umschlag: alle Screens sind echte native SwiftUI-Screens im
Stundello-Design (Weiß, Fast-Schwarz, schwarze Primär-Knöpfe) mit
Liquid-Glass-Flächen, wo iOS 26 sie hergibt.

> **Wichtig:** Bauen, Signieren und Hochladen geht **nur auf deinem Mac** —
> auf dem Server gibt es kein Xcode. Der Code hier wurde sorgfältig von
> Hand geschrieben und geprüft, aber **nicht kompiliert**. Der erste
> Xcode-Bau ist der ehrliche Prüfstein; kleine Korrekturen dort sind
> möglich und normal.

## Voraussetzungen

1. **Apple Developer Program** (99 $/Jahr) — nötig für TestFlight & App Store.
   Für Festag hast du den Account bereits.
2. **Xcode 26** aus dem Mac App Store (für die echten Liquid-Glass-APIs;
   mit Xcode 15/16 baut die App auch, fällt aber auf die Material-Variante
   zurück — siehe „Liquid Glass" unten).
3. **XcodeGen**: `brew install xcodegen`

## Schritt für Schritt

### 1. Aktuellen Stand auf den Mac holen

Der `ios/`-Ordner liegt im Stundello-Repo (`viastefan/abcde`), sobald der
große Stundello-Push durch ist:

```bash
git clone git@github.com:viastefan/abcde.git
cd abcde/ios
```

(Bei bestehender Kopie: `git pull`.)

### 2. Projekt erzeugen und öffnen

```bash
xcodegen generate
open Stundello.xcodeproj
```

Es entsteht `Stundello.xcodeproj` (wird nicht eingecheckt, jederzeit neu
erzeugbar).

### 3. Team & Signierung einstellen

1. Links das Projekt **Stundello** anklicken → Target **Stundello** → Tab
   **Signing & Capabilities**.
2. **Automatically manage signing** anhaken.
3. Bei **Team** dein Apple-Developer-Team auswählen.
4. Die Bundle-ID ist `de.stundello.app`. Falls Xcode meldet, dass sie belegt
   ist: in `project.yml` ändern, erneut `xcodegen generate` ausführen und
   hier vermerken, welche ID aktiv ist.
   **Aktive Bundle-ID: `de.stundello.app`**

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
   anlegen (Bundle-ID `de.stundello.app`), Build erscheint nach kurzer
   Verarbeitung unter TestFlight.

## Was die App kann (Screens)

| Screen | Inhalt |
|---|---|
| **Welcome** | Minimal: Punktring-Logo + „Stundello", zentriert, ~1,6 s (Referenz-Regel), dann Sitzungs-Check |
| **Anmelden** | Gleiches Konto wie die Web-App (Sitzungs-Cookie), darunter ehrlicher Vorschau-Einstieg ohne Konto |
| **Heute** | Dashboard „Was heute ansteht" — **modular je Rolle**: Arbeitskraft (laufende Schicht, Aufgaben, erledigte Zeiten + Abschluss-Status), Admin (Team-Stand: anwesend/geplant/offene Aufgaben, Team-Liste, letzte Kontrollen), Client (eigene Objekte, letzte Kontrollen, Kontrolle eintragen) |
| **Session** | Großer runder Timer (Netto-Zeit, Pausen/Fahrzeit getrennt wie im Web), Start/Pause/Weiter, Standort beim Schichtstart (Markierung statt Blockade, wie im Web), **Session-Story**: Momente mit Foto/Notiz/Zeit/Standort |
| **Schicht-Abschluss** | Beim Schichtende oder nachträglich: Zustands-Skala (leicht / normal / stark verschmutzt) + Kurzkommentar — wie `closeout` der Web-API |
| **Aufgaben** | Heutige + offene Aufgaben, Bereichs-Checklisten mit den 18 Bereichs-Icons in ihren Farben, Fortschritts-Ring, Abhaken per API |
| **Kontrolle** | Historie der Rundgänge (Admin) und Auftraggeber-Kontrollen (Client) je Objekt; **Kontroll-Formular**: Objekt, Bereiche mit Häkchen + Zustand, Kommentar, Foto |
| **Composer** | KI-Eingabeleiste unten (Heute + Session): versteht Schnellbefehle (Start · Pause · Weiter · Stopp) über die echte API; freie Sätze deutet aktuell der Parser der Web-App — die Leiste sagt das offen |
| **Mehr** | Konto, Firma, Objekte, Vorschau-Status, Aktualisieren, Abmelden |

## Daten — ehrlich

- Echt angebunden: `POST /api/auth/login|logout`, `GET/POST/PATCH
  /api/shifts` (Start, Pause, Stopp, Momente, Abschluss), `GET/PATCH
  /api/tasks`, `GET /api/company`, `GET/POST /api/inspections`,
  `GET /api/admin/overview`. Anmeldung per Sitzungs-Cookie (`tmax_session`),
  das `URLSession` automatisch führt — kein Token im Code.
- **Vorschau-Modus** (auf dem Anmelde-Screen und ohne Server): klar
  gekennzeichnete Beispiel-Daten (`Core/DemoData.swift`) mit sichtbarem
  Banner. Nichts davon geht an den Server.
- Server-Basis steht in `Stundello/AppConfig.swift`
  (`https://abcde-festag.vercel.app`) — nach dem Domain-Kauf dort auf
  stundello.de umstellen.

## Liquid Glass — ehrliche API-Lage

- Echtes Liquid Glass braucht **iOS 26**: `glassEffect`,
  `GlassEffectContainer`, `.buttonStyle(.glass/.glassProminent)` und die
  automatisch gläserne Tab-Bar. Diese APIs stecken in
  `Stundello/Design/Glass.swift` hinter `#available(iOS 26.0, *)`.
- Deployment-Target ist **iOS 18**: Auf iOS 18–25 fallen Glas-Flächen auf
  `.ultraThinMaterial` + Haarlinie + weichen Schatten zurück — gleiche
  Form, gleiche Radien (Karte 28, Composer 26).
- Zum Kompilieren der iOS-26-Zweige braucht es das **iOS-26-SDK
  (Xcode 26)**. Wer nur Xcode 15/16 hat: Deployment-Target in `project.yml`
  auf 26.0 heben geht dort nicht — stattdessen Glass.swift-Fallback nutzen
  (die `#available`-Zweige in Xcode als Fehler markieren und kurz
  auskommentieren) oder gleich Xcode 26 installieren.

## Bekannte offene Punkte

- **App-Icon:** `icon-1024.png` wurde aus dem Web-Icon (512 px)
  hochskaliert — vor der Store-Einreichung als echtes 1024er neu rendern
  (`scripts/gen-logo.mjs` im Web-Projekt bzw. Design-Export). Das Logo ist
  laut Stand ohnehin „nicht final" (Stefan, 9. Dez. 2026).
- **Push:** bewusst noch nicht enthalten (kein `aps-environment` in den
  Entitlements) — kommt, wenn der Server APNs-Versand hat.
- **Registrierung** läuft in der Web-App; die native App verweist ehrlich
  darauf statt einen zweiten Weg zu bauen.
- **Composer-KI:** Freie Sätze nativ deuten (gleicher Parser wie
  `src/lib/aiparse.ts`) ist der nächste Ausbauschritt.
- Vor dem Store-Start: Datenschutzerklärung + Support-URL in App Store
  Connect pflegen, Screenshots (6,9") aufnehmen.
