# Sicherheit in Stundello — Stand 13.12.2026

Dieses Dokument hält fest, was im Code nachweisbar gilt, wie es geprüft
wird und was noch offen ist. Die Seite `/sicherheit` behauptet nur, was
hier als „belegt“ steht.

## Prüfskripte (gegen einen laufenden Server)

| Skript | Prüft | Stand |
|---|---|---|
| `node scripts/security-check.mjs http://localhost:3106` | 401 ohne Sitzung, 403 für Mitarbeiter auf Admin-Routen, fremde Firma sieht und ändert nichts (Zeiten, Audit, Import-Chargen, Belohnungen, Dateien, Schicht-Fotos), Freigaben gesperrt, Korrektur nur mit Grund, Abmelden, Code-Sperre, Sicherheits-Kopfzeilen | 43/43 bestanden |
| `node scripts/import-check.mjs http://localhost:3106` | Einwilligung Pflicht, zeilengenaue Fehler, Duplikate, Idempotenz, 1200 Zeilen in Abschnitten, Rückgängig, fremde Firma 404, SSRF-Schutz beim Kalender-Abo | 25/25 bestanden |
| `node scripts/game-check.mjs http://localhost:3106` | Punkte idempotent (auch gleichzeitig), Prüfsummen-Kette erkennt Manipulation, Einlösen nur mit Bestätigung, Korrektur nur mit Grund, keine Rangliste, Rechte | 26/26 bestanden |

## Belegt

- **Freigaben sind gesperrt.** Eine freigegebene Schicht trägt Prüfsumme
  und Schnappschuss (`lib/approval.ts`). Ändern, Löschen oder erneutes
  Entscheiden gibt 409. Änderungen danach laufen als Korrektur-Vorgang
  mit Pflicht-Grund (`/api/admin/times` POST, `/api/corrections`); das
  Original bleibt lesbar, die Korrektur verweist darauf.
- **Mandanten-Trennung serverseitig.** Jede Admin-Route ermittelt die
  Firma aus der Sitzung, nie aus dem Body. Fremde Firmen bekommen 404
  oder 403 (siehe Prüfskript).
- **Dateien geschützt.** `/api/files/...` liefert nur an Angemeldete
  derselben Firma (403 sonst). Mit `SCHIFTA_BLOB_ACCESS=private` liegen
  Dateien im privaten Blob und werden nur über diese Route ausgespielt.
- **Exporte nur freigegeben.** Der Lohn-Export enthält nur freigegebene
  Zeiten, trägt Prüfvermerk und Prüf-ID, steht selbst in der
  Protokoll-Kette und im Audit (`export.payroll`).
- **Audit je Firma.** `listAudit` filtert nach Firma; neue Aktionen:
  `time.correct`, `export.payroll`, `import.run`, `import.undo`,
  `game.correct`, `game.settings`, `game.redeem`, `schedule.update`.
- **Punkte-Konto fälschungserkennend.** Jede Buchung hängt an einer
  Hash-Kette je Person (`lib/game.ts`, `verifyLedger`), Idempotenz über
  (Art, Bezug) am Ketten-Kopf.
- **Keine Geheimnisse in Logs.** Zugangsdaten (Blob-Token, Sitzungs-
  Schlüssel) werden nur serverseitig gelesen und nicht ausgegeben;
  Fehlermeldungen nennen keine Werte.

## Rollenmatrix

| Bereich | Admin (Inhaber) | Mitarbeiter | Auftraggeber (Client) | ohne Sitzung |
|---|---|---|---|---|
| Eigene Schichten erfassen | ja | ja | nein | nein |
| Zeiten der Firma sehen, freigeben | ja | nein (403) | nein | nein (401) |
| Freigegebene Zeit ändern | nur als Korrektur mit Grund | nein (409) | nein | nein |
| Lohn-Export | ja, nur freigegeben | nein (403) | nein | nein |
| Audit, Protokoll | ja, nur eigene Firma | nein (403) | nein | nein |
| Daten übernehmen (Import, Rückgängig) | ja | nein (403) | nein | nein |
| Kalender: Einsätze anlegen, verschieben | ja, mit Folgen-Prüfung | nur eigene Sicht | nein | nein |
| Belohnungen: Einstellungen, Katalog, Korrektur, Einlösung bestätigen | ja | nein (403) | nein | nein |
| Belohnungen: eigenes Konto, Prämie anfragen, „Sag Danke“ | ja | ja | nein | nein |
| Dateien | eigene Firma | eigene Firma | eigene Firma | nein (401) |

## Backup-Stand (ehrlich)

- Im Code gibt es **kein automatisches Backup**. Der Speicher ist ein
  JSON-Store auf Vercel Blob (Produktion) bzw. Dateien in `.data` (lokal).
- Vorhanden: Datenauskunft je Person (`/api/privacy`, `/api/export`),
  Lohn- und Steuer-Exporte, Rückgängig je Import-Charge.
- Offen (Entscheidung Stefan): ein regelmäßiger Export des Blob-Speichers
  an einen zweiten Ort (z. B. täglicher Job über `/api/jobs/run`).

## Muss Stefan setzen

- Privaten Vercel-Blob-Speicher anlegen und `SCHIFTA_BLOB_ACCESS=private`
  setzen. Ohne diese Variable sind hochgeladene Dateien über ihre
  (unratbare) Blob-Adresse öffentlich erreichbar.

## Nicht belegt (darum nicht auf `/sicherheit`)

- Speicherort Frankfurt: im Repository ist keine Region festgelegt; das
  hängt an den Vercel-Projekt-Einstellungen.
- Prüf-ID auf Kunden-Berichten: Prüf-IDs tragen bisher Lohn- und
  Steuer-Exporte, nicht die Kunden-Berichte.
