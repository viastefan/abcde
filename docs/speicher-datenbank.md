# Datensätze in die Datenbank (Ziel: unter 10 Cent am Tag)

Stand 28.12.2026. Gebaut und lokal geprüft, **nicht live**. Live erst, wenn Stefan Ja sagt.

## Warum
Im Blob ist jeder Datensatz eine eigene Datei, und jeder Zugriff kostet. Gemessen (lokal, Demo-Firma, Leitung):

| | vorher | nachher |
|---|---|---|
| Fenster offen, niemand da | ca. 111.000 Lesen und 7.200 Auflisten je Stunde, ca. 8 Cent | Takte ruhen nach 5 Minuten |
| Hintergrund-Lauf mit allen Demo-Räumen (96-mal am Tag) | 2.528 Lesen, 246 Auflisten, 33 Schreiben | 36 Datenbank-Abfragen |
| `/api/projects/today` | 111 Lesen, 13 Auflisten | 17 Datenbank-Abfragen |

## Was sich ändert
- `SCHIFTA_DATA_BACKEND=postgres` legt alle Datensätze in eine Tabelle (`src/lib/store-db.ts`). Ohne den Schalter bleibt alles beim Blob.
- Fotos und PDFs bleiben im privaten Blob; in der Tabelle steht dazu nur eine Zeile ohne Inhalt.
- `updateJson` schreibt nur, wenn der Stand unverändert ist (4 Prozesse, 160 Änderungen, keine verloren).
- `src/lib/active.ts`: Abfragen ruhen ohne Zuschauer. Der Live-Standort läuft weiter. Neue Takte immer mit `everyActive`.
- Der Hintergrund-Lauf lässt Demo-Firmen und Demo-Konten aus.

## Einschalten
1. Supabase-Projekt `stundello` in **Frankfurt (eu-central-1)** anlegen, `scripts/speicher-datenbank.sql` ausführen.
2. In Vercel (Projekt stundello, nur Production): `STUNDELLO_DATABASE_URL` (Transaction Pooler, Port 6543) und `SCHIFTA_DATA_BACKEND=postgres`. `PRIVAT_READ_WRITE_TOKEN` bleibt für die Dateien.
3. Datenschutzerklärung und /daten um Supabase ergänzen, Vertrag zur Auftragsverarbeitung mit Supabase abschließen.
4. „live". Die Datenbank beginnt leer: alle melden sich neu an. Sollen Daten mit, vorher ein Kopier-Skript bauen.

Zurück: beide Variablen entfernen und neu ausrollen. Was in der Zwischenzeit neu war, fehlt dann im Blob.

## Grenzen
Gratis-Tarif: 5 GB Übertragung im Monat, bei etwa 45 MB je aktiver Fenster-Stunde rund 110 Stunden. Darüber Supabase Pro oder die Ansichten sparsamer laden. Vercel-Funktionen kosten weiter je Anfrage (grob 1 Cent je aktiver Stunde).
