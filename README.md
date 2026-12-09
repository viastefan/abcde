# Schifta

**Zeiterfassung ohne Zettelwirtschaft.** Ein Tipp genügt: Arbeitszeit und Standort sind erfasst — Pausen inklusive, für jeden Beruf und jeden Einsatzort.

## Was die App kann (Phase 1)

- **Konto per E-Mail** — Registrierung und Login, Passwort sicher gehasht (scrypt), Session per signiertem Cookie.
- **Stempeln** — Start / Pause / Weiter / Stopp mit exakten Zeitstempeln.
- **Standort** — Bei Start und Stopp wird die Position per Browser-Geolocation erfasst, inklusive gemessener Genauigkeit (nur mit Freigabe des Geräts, kein Dauer-Tracking).
- **Übersicht** — Heutige Arbeitszeit groß, abgeschlossene Schichten als ruhige Liste mit Dauer, Pausen und Standort-Markierung.
- **Daten** — Ein JSON-Datensatz pro Nutzer/Schicht in Vercel Blob (lokal ohne Token: In-Memory-Fallback).
- **Mails** — Willkommens-Mail über Resend im Festag-Template (Absender `noreply@festag.app`, Anzeigename „Schifta"), sobald `RESEND_API_KEY` gesetzt ist.

## Als Nächstes (Wochenplan)

Arbeits-Kalender mit Soll/Ist und Erinnerungen → Verträge + Rechnungen aus den Zeiten → Rundgang-Dokumentation mit Foto/Notiz und KI-Bericht, der automatisch an die Gegenseite geht. Das vollständige Konzept liegt bei Stefan (t-max-konzept.md).

## Entwicklung

```bash
npm install
npm run dev     # http://localhost:3000
npm run build
```

Umgebungsvariablen siehe `.env.example`: `AUTH_SECRET`, `BLOB_READ_WRITE_TOKEN` (setzt Vercel automatisch, sobald ein Blob-Store verbunden ist), `RESEND_API_KEY`, `NEXT_PUBLIC_APP_URL`.

## Stack

Next.js 15 · React 19 · TypeScript · Tailwind CSS 4 · Vercel Blob · Resend
