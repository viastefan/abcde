# Stundello

**Zeiterfassung ohne Zettelwirtschaft.** Ein Tipp genügt: Arbeitszeit und Standort sind erfasst — Pausen inklusive, für jeden Beruf und jeden Einsatzort. Innen komplex, bedienbar wie eine Apple-App: einfach weiß, Fast-Schwarz, keine Farbflächen.

## Was die App kann

- **Konto** — Registrierung/Login per E-Mail (Passwort scrypt-gehasht, Session signiert + rotiert nach 24 h) oder per **Google/Apple** (OAuth, sobald die Zugangsdaten hinterlegt sind).
- **Schicht starten** — Start / Pause / Weiter / Stopp mit genauer Uhrzeit und Standort (Browser-Geolocation, nur mit Freigabe, kein Dauer-Tracking). **Session-Story**: Momente mit Foto, Notiz und Standort während der Session, dauerhaft als Timeline gespeichert und Teil des Zeiten-Berichts.
- **Kalender** — Monatsansicht mit Soll/Ist pro Tag, Einsatz-Planung und Erinnerungen.
- **Verträge + Rechnungen** — Kunden mit Stundensatz anlegen, Rechnungen aus den Zeiten erzeugen (eindeutige Nummern), als PDF herunterladen oder per Mail versenden, Zeiten als CSV/PDF exportieren.
- **Rundgang** — Objekt-Begehung mit Foto, Notiz und Kategorie je Eintrag; daraus entsteht ein Bericht, der per Mail an die Gegenseite geht.
- **Wochenbericht** — Zusammenfassung der Woche per Mail an die eigene Adresse.
- **Firma + Aufgaben** — Admin legt eine Firma an, lädt Leute per Einladungs-Code oder E-Mail ein. Aufgaben werden in **Bereiche** mit eigenen Icons aufgeteilt; Mitarbeiter haken Bereiche ab (mit Foto/Notiz), Fortschrittsring inklusive. Admin sieht Team-Status, Verlauf (Audit-Log) und den ehrlichen **System-Status** aller Verbindungen.
- **AI-Eingabefeld** — ChatGPT-artige Eingabezeile unten: Admins diktieren/schreiben Einsätze und Aufgaben in natürlicher Sprache; eine regelbasierte Auswertung zeigt eine Vorschau, gespeichert wird erst nach Bestätigung.
- **Desktop + Mobil** — Ab 1024 px Breite volles Desktop-Layout mit Seitenleiste und Mehrspaltigkeit; darunter die bewährte Mobil-Ansicht. Als PWA installierbar.

## Daten & Verbindungen

Ein JSON-Datensatz pro Datensatz über einen Adapter (`src/lib/store.ts`): `memory` (Server-Speicher, flüchtig) oder `blob` (Vercel Blob, dauerhaft). Umschalten per `SCHIFTA_DATA_BACKEND` — ohne Angabe gilt: Blob, sobald ein `BLOB_READ_WRITE_TOKEN` gesetzt ist. Mails laufen über Resend (Absender `noreply@festag.app`, Anzeigename „Stundello"); ohne `RESEND_API_KEY` zeigen die betroffenen Aktionen ehrlich „ausstehend" statt zu simulieren. Der Admin-Bereich zeigt unter „System" den echten Status jeder Verbindung.

## Entwicklung

```bash
npm install
npm run dev              # http://localhost:3000
npm run build
node scripts/gen-logo.mjs        # Logo-Icons (Favicon/PWA) neu erzeugen + Enthalten-Beweis prüfen
BASE=http://localhost:3109 node scripts/e2e-core-flow.mjs   # Kernfluss-Test gegen einen laufenden Server
```

Umgebungsvariablen siehe `.env.example`: `AUTH_SECRET`, `BLOB_READ_WRITE_TOKEN` (setzt Vercel automatisch, sobald ein Blob-Store verbunden ist), `SCHIFTA_DATA_BACKEND`, `RESEND_API_KEY`, `NEXT_PUBLIC_APP_URL`, Google-/Apple-OAuth (`GOOGLE_CLIENT_ID/SECRET`, `APPLE_CLIENT_ID/TEAM_ID/KEY_ID/PRIVATE_KEY`), optional `FESTAG_API_URL`.

## Stack

Next.js 15 · React 19 · TypeScript · Tailwind CSS 4 · Vercel Blob · Resend
