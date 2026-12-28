# Umzug in den privaten Speicher

Heute liegen alle Datensätze in einem öffentlichen Speicher: Wer Adresse und Pfad kennt, liest sie ohne Anmeldung.
Danach geht es nur noch mit Anmeldung. Gestartet wird erst, wenn Stefan Ja sagt.

## Kurzer Weg: leer neu anfangen

Möglich, solange nur Testkonten drin sind (Stefan, 28.12.2026). Ob die Testdaten wegfallen, entscheidet Stefan.
Vorher nachsehen, ob im Admin-Bereich echte Anfragen aus dem Website-Chat oder Newsletter-Anmeldungen liegen.
Dann nur Schritt 2, 5, 7 und 8. Schritte 3, 4 und 6 entfallen.
Alle melden sich neu an und legen ihre Firma neu an.

## Stefans Schritte

1. **Vercel-Rechnung:** Stefan wartet Vercels Antwort nicht ab (28.12.2026). Sperrt Vercel das Konto mittendrin, bleibt der
   alte Speicher unverändert, und das Kopieren lässt sich später fortsetzen.
2. **Neuen Speicher anlegen.** Vercel → Team „Festag App“ → Storage → Create Storage → Blob → Continue.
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
5. **Umschalten.** Vercel → Storage → `stundello-privat` → Connect Project:
   - Project: `stundello`, Environments: nur **Production**, Sensitive an
   - Custom Environment Variable Prefix: **PRIVAT** (nicht leer lassen, sonst entsteht `BLOB_STORE_ID`)
   - Haken bei **Add a read-write token env var to this connection**

   Das legt `PRIVAT_READ_WRITE_TOKEN` an, niemand muss einen Schlüssel kopieren. `BLOB_READ_WRITE_TOKEN` bleibt stehen.
   Dann „live" sagen. Erst mit dem neuen Stand wirkt der Schalter, der bisherige Stand kennt den Namen nicht.
6. **Gleich danach die letzte Zeile aus Schritt 4 noch einmal** ausführen, im selben Terminal. Das holt nach, was
   während des Kopierens neu war. Steht dort KONFLIKT, bitte weitergeben: Dieser Eintrag wurde auf beiden Seiten geändert.
7. **Prüfen** auf Web, iPhone und Android: anmelden, Profilbild, Firmenlogo, Schichtfoto, ein PDF mit Unterschrift.
8. **Erst wenn alles stimmt:** alten Speicher in Vercel löschen, dazu `~/stundello-umzug.json` (enthält E-Mail-Adressen)
   und die Variable `BLOB_READ_WRITE_TOKEN`. Bis dahin bleiben die alten Daten öffentlich lesbar, also nicht liegen lassen.

## Kosten

Stand 27.12.2026, Tarif Pro, Frankfurt, netto: 0,025 $ je GB und Monat, 5,40 $ je Million Schreibvorgänge, 0,05 $ je GB
Übertragung ([Preise](https://vercel.com/docs/pricing/regional-pricing/fra1)). Das Kopieren von 10.000 Dateien kostet also
rund 0,05 $ plus Übertragung. Doppelt bezahlt wird nur, bis der alte Speicher weg ist. Danach laufen Bilder über den Server
statt direkt aus dem Speicher; dafür kommen je GB etwa 0,15 $ und 0,06 $ dazu.

## Zurück

Bis Schritt 8: `PRIVAT_READ_WRITE_TOKEN` entfernen und neu ausrollen, dann gilt wieder der alte Speicher.
Was nach dem Umschalten neu gespeichert wurde, fehlt dort.

## Für die Technik

- Ein Schalter genügt: `PRIVAT_READ_WRITE_TOKEN`, oder von Hand `SCHIFTA_BLOB_PRIVATE_TOKEN`. `SCHIFTA_BLOB_ACCESS` ist nicht nötig.
- Schon ohne Präfix verbunden? Nicht neu ausrollen, Verbindung lösen und mit Präfix PRIVAT neu verbinden.
- Der Schlüssel geht bei jedem Aufruf ausdrücklich mit,
  weil der Blob-Baustein sonst die `BLOB_STORE_ID` nimmt, die Vercel beim Verbinden setzt.
- Das Skript ändert den alten Speicher nie, ist wiederholbar und überschreibt nichts, was im neuen jünger ist.
- Geprüft gegen eine Nachbildung: `node scripts/blob-umzug-check.mjs`. **Noch nie gegen echten Vercel-Blob gelaufen**,
  ebenso ungeprüft: Bilder auf echten Geräten und die genauen Beschriftungen im Vercel-Fenster.
