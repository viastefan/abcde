# Umzug in den privaten Speicher

Heute liegen alle Datensätze in einem öffentlichen Speicher: Wer Adresse und Pfad kennt, liest sie ohne Anmeldung.
Danach geht es nur noch mit Anmeldung. Gestartet wird erst, wenn Stefan Ja sagt.

## Stefans Schritte

1. **Offene Vercel-Rechnung klären.** Vorher nicht umziehen, sonst kann das Konto mittendrin stillstehen.
2. **Neuen Speicher anlegen.** Vercel → Team „Festag App" → Storage → Create Database → Blob.
   - Zugriff: **Private** (lässt sich später nicht ändern)
   - Region: **Frankfurt (fra1)** (lässt sich später nicht ändern, voreingestellt ist USA)
   - Name: `stundello-privat`
   - Noch **nicht** mit dem Projekt verbinden.
3. **Zwei Schlüssel bereitlegen**, je einen vom alten und vom neuen Speicher (Read-Write Token, beginnt mit
   `vercel_blob_rw_`). Nie in den Chat und nie ins Repo kopieren.
   Zeigt Vercel beim neuen Speicher keinen an: Bescheid geben, das klären wir vor Schritt 4.
4. **Kopieren**, am Mac im Ordner des Projekts. Das Terminal fragt nach beiden Schlüsseln, sie bleiben unsichtbar:
   ```
   npm ci
   read -s "ALT_TOKEN?Alter Schlüssel: "; echo; read -s "NEU_TOKEN?Neuer Schlüssel: "; echo; export ALT_TOKEN NEU_TOKEN
   PROBE=1 node scripts/blob-auf-privat.mjs
   node scripts/blob-auf-privat.mjs
   ```
   Die dritte Zeile zählt nur. Am Ende der vierten muss stehen: 0 Fehler, 0 ohne Anmeldung lesbar.
5. **Umschalten.** Vercel → Projekt `stundello` → Settings → Environment Variables → neu, nur für Production:
   `SCHIFTA_BLOB_PRIVATE_TOKEN` = neuer Schlüssel. `BLOB_READ_WRITE_TOKEN` bleibt stehen.
   Dann „live" sagen. Erst mit dem neuen Stand wirkt der Schalter.
6. **Gleich danach die letzte Zeile aus Schritt 4 noch einmal** ausführen, im selben Terminal. Das holt nach, was
   während des Kopierens neu war. Steht dort KONFLIKT, bitte weitergeben: Dieser Eintrag wurde auf beiden Seiten geändert.
7. **Prüfen** auf Web, iPhone und Android: anmelden, Profilbild, Firmenlogo, Schichtfoto, ein PDF mit Unterschrift.
8. **Erst wenn alles stimmt:** alten Speicher in Vercel löschen, dazu `~/stundello-umzug.json` (enthält E-Mail-Adressen)
   und die Variable `BLOB_READ_WRITE_TOKEN`. Bis dahin bleiben die alten Daten öffentlich lesbar, also nicht liegen lassen.

## Zurück

Bis Schritt 8: `SCHIFTA_BLOB_PRIVATE_TOKEN` entfernen und neu ausrollen, dann gilt wieder der alte Speicher.
Was nach dem Umschalten neu gespeichert wurde, fehlt dort.

## Für die Technik

- Ein Schalter genügt; `SCHIFTA_BLOB_ACCESS` ist nicht nötig. Der Schlüssel geht bei jedem Aufruf ausdrücklich mit,
  weil der Blob-Baustein sonst die `BLOB_STORE_ID` nimmt, die Vercel beim Verbinden setzt.
- Das Skript ändert den alten Speicher nie, ist wiederholbar und überschreibt nichts, was im neuen jünger ist.
- Geprüft gegen eine Nachbildung: `node scripts/blob-umzug-check.mjs`. **Noch nie gegen echten Vercel-Blob gelaufen**,
  ebenso ungeprüft: Bilder auf echten Geräten und die genauen Beschriftungen im Vercel-Fenster.
