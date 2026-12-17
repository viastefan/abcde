# Stundello für den Mac (.dmg)

Ein eigenes Fenster auf die Stundello-App (Electron), als signierte und von
Apple beglaubigte `.dmg`. Ohne Signatur und Beglaubigung blockiert macOS
die App beim Öffnen, deshalb wird die Datei nur so veröffentlicht.

## Was du einmal brauchst

1. Im Apple-Developer-Konto ein Zertifikat **Developer ID Application**
   anlegen und als `.p12` mit Passwort exportieren (Schlüsselbund).
2. Ein **app-spezifisches Passwort** für deine Apple-ID (appleid.apple.com).
3. Deine **Team-ID** (developer.apple.com, Mitgliedschaft).

## Auf dem Mac bauen

```bash
cd desktop
npm install
export CSC_LINK=/pfad/zum/zertifikat.p12
export CSC_KEY_PASSWORD='…'
export APPLE_ID='deine@apple-id'
export APPLE_APP_SPECIFIC_PASSWORD='…'
export APPLE_TEAM_ID='XXXXXXXXXX'
npm run dist          # ergibt dist/Stundello-1.0.0-universal.dmg
```

`npm start` öffnet die App ohne Bauen zum Ausprobieren.

## Automatisch bauen (GitHub)

`desktop/release-workflow.yml` nach `.github/workflows/desktop.yml` legen
und die fünf Werte oben als Repository-Secrets eintragen (`CSC_LINK` als
Base64 der `.p12`). Ein Tag `desktop-v1.0.0` baut die `.dmg` und hängt
sie an ein Release.

## Auf der Website freischalten

Die Adresse der fertigen `.dmg` in Vercel als
`NEXT_PUBLIC_DESKTOP_DMG_URL` eintragen. Dann zeigt `/download` die Taste
„Für Mac laden (.dmg)“. Bis dahin installiert die Seite Stundello aus dem
Browser als App im Dock.
