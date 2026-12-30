# Die Karte schlauer nutzen: fünf Ideen (nichts davon gebaut)

Aufwand: Schätzung für Server, Web und iPhone zusammen. Android jeweils zusätzlich.

1. **Karte am Objekt zeigen oder Objekt-QR scannen als Anwesenheits-Nachweis.** Am Objekt hängt ein QR-Schild (`lib/signs-qr.ts` gibt es). Die Kraft scannt es beim Starten; an der Schicht steht „am Objekt bestätigt". Hilft drinnen, wo GPS ungenau ist, und kann die Sperre „Start nur am Objekt" ersetzen, wenn der Punkt nicht passt. Start bleibt ein Tipp. Gegen abfotografierte Schilder: nur zusammen mit grobem Standort werten. Aufwand: 2 bis 3 Tage.

2. **Ausweis für den Kunden.** Eigener, zweiter QR auf der Karte, der nur Foto, Vorname, Firma und „arbeitet heute an diesem Objekt: ja/nein" zeigt. Gilt 2 Minuten (wechselnder Code). Nie Kontonummer, Lohn oder Nachweise; der heutige QR mit Abrufcode darf dafür nicht benutzt werden. Aufwand: 2 Tage.

3. **Nachweise wandern beim Arbeitgeber-Wechsel mit.** Die Person wählt einzelne Nachweise (Belehrungen, Führungszeugnis, Stundensumme) und gibt sie der neuen Firma für 14 Tage frei. Verträge und Lohn der alten Firma sind nie wählbar. Jede Freigabe und jeder Abruf steht im Protokoll, widerrufbar. Aufwand: 3 bis 4 Tage, Datenschutz-Text prüfen lassen.

4. **Ablauf-Erinnerung je Nachweis.** Beim Hochladen optional „gültig bis" (Führungszeugnis, Belehrung, Aufenthaltstitel). 30 Tage vorher Meldung an Person und Leitung, auf der Karte „läuft bald ab". Aufwand: 1 Tag (Feld am Upload, Lauf in `lib/jobs`).

5. **Firmenkarte für die Leitung.** Eine Karte mit Firmennachweisen (Betriebshaftpflicht, Gewerbeanmeldung, Unbedenklichkeitsbescheinigungen), die der Auftraggeber per befristetem Link sieht, dazu je Kraft nur „Belehrt: ja, am …". Aufwand: 3 Tage.
