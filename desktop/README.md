# Stundello für Mac und Windows

Ein eigenes Fenster auf die Stundello-App (Electron). Die App selbst kommt von stundello.com und ist darum immer aktuell. Neu bauen musst du nur, wenn sich dieser Rahmen ändert (`main.js`, `offline.html`).

**Was der Rahmen kann:** eigene Anmeldung, die bleibt; Mitteilungen vom System mit Klick zu den Nachrichten; Zahl der ungelesenen am Symbol (Mac) oder blauer Punkt (Windows); deutsches Menü mit Kürzeln (Heute 1, Nachrichten 2, Plan 3, Zeiten 4, Objekte 5, Aufgaben 6, Team 7, jeweils mit Cmd oder Strg); Fenster merkt sich Größe und Ort; Drucken; Rechtschreibung; eine ruhige Seite ohne Netz, die von selbst weitergeht; Links `stundello://einladung/…`. Fremde Seiten öffnen im Browser, nur die Kasse von Stripe bleibt im Fenster.

**Grenzen:** Mitteilungen kommen, solange die App geöffnet ist (am Mac auch bei geschlossenem Fenster). Anmelden mit Google lässt Google in solchen Fenstern nicht zu, dort bleibt der Code per E-Mail.

## Ausprobieren

```bash
cd desktop
npm install
npm start
```

Gegen einen anderen Server: `STUNDELLO_URL=http://localhost:3000 npm start`

## Was du für die Freigabe einmal brauchst

**Mac:** Ohne Signatur und Beglaubigung blockiert macOS die App.
1. Im Apple-Developer-Konto ein Zertifikat **Developer ID Application** anlegen und als `.p12` mit Passwort exportieren.
2. Ein **app-spezifisches Passwort** für deine Apple-ID (appleid.apple.com).
3. Deine **Team-ID** (developer.apple.com, Mitgliedschaft).

**Windows:** Ohne Zertifikat zeigt Windows beim ersten Öffnen eine Warnung („Der Computer wurde durch Windows geschützt“). Mit einem Code-Signing-Zertifikat verschwindet sie.

## Bauen

```bash
# auf dem Mac
export CSC_LINK=/pfad/zum/zertifikat.p12 CSC_KEY_PASSWORD='…' APPLE_ID='…' APPLE_APP_SPECIFIC_PASSWORD='…' APPLE_TEAM_ID='…'
npm run mac          # dist/Stundello-1.1.0-Mac.dmg
```

```bash
# auf Windows (unter Linux braucht der Installer zusätzlich wine)
npm run win          # dist/Stundello-1.1.0-Windows.exe
```

## Automatisch bauen (GitHub)

`desktop/release-workflow.yml` nach `.github/workflows/desktop.yml` legen und die Werte oben als Repository-Secrets eintragen (`CSC_LINK` als Base64 der `.p12`, für Windows `WIN_CSC_LINK` und `WIN_CSC_KEY_PASSWORD`). Ein Tag `desktop-v1.1.0` baut beide und hängt sie an ein Release.

## Auf der Website freischalten

Die Adressen der fertigen Dateien in Vercel als `NEXT_PUBLIC_DESKTOP_DMG_URL` und `NEXT_PUBLIC_DESKTOP_EXE_URL` eintragen. Dann zeigt `/download` „Für Mac laden“ und „Für Windows laden“. Bis dahin installiert die Seite Stundello aus dem Browser als App.
