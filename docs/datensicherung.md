# Datensicherung

Einmal am Tag holt Stefans Mac alles aus dem privaten Speicher `stundello-privat`, verschlüsselt es und legt es in
`~/Stundello-Sicherung` ab. Die Kopie liegt damit nicht bei Vercel: Sie bleibt auch, wenn dort Daten verloren gehen oder das
Konto gesperrt wird. Nichts davon kommt in GitHub oder ins Netz.

## Einrichten (Stefan, einmal, etwa fünf Minuten)

Der neue Speicher ist seit 28.12.2026, 11:41 Uhr live.

1. **Lesbaren Schlüssel holen.** `PRIVAT_READ_WRITE_TOKEN` ist „Sensitive" und lässt sich nicht mehr anzeigen. Deshalb eine zweite
   Verbindung nur für Development, die Vercel [nicht als Sensitive speichert](https://vercel.com/docs/environment-variables/sensitive-environment-variables):
   Storage → `stundello-privat` → Connect Project → `stundello`, nur **Development**, Prefix **SICHERUNG**, Haken bei
   **Add a read-write token env var to this connection**. Danach steht unter Environment Variables `SICHERUNG_READ_WRITE_TOKEN`
   zum Kopieren. Nie in den Chat. Die bestehende Verbindung mit PRIVAT nicht anfassen, ein neuer Build ist nicht nötig.
   Kopieren über ••• → Copy to Clipboard, genau einmal einfügen.
   **Nie auf „Revoke Token" klicken**, auch wenn Vercel es empfiehlt: Die App und die Sicherung arbeiten mit diesem Schlüssel.
2. Im Terminal einfügen (holt nur diese zwei Dateien, am Projektordner ändert sich nichts), dann den Schlüssel einfügen:
   ```
   cd ~/schifta && git fetch origin main && mkdir -p ~/Stundello-Einrichten && git archive FETCH_HEAD "Datensicherung einrichten.command" scripts/sicherung.mjs | tar -x -C ~/Stundello-Einrichten && ~/Stundello-Einrichten/Datensicherung\ einrichten.command
   ```
   Ist der Projektordner aktuell, geht auch ein Doppelklick auf **Datensicherung einrichten**.
3. Den angezeigten **Schlüssel der Sicherung** in der Passwort-App speichern. Ohne ihn ist die Sicherung wertlos.
4. **`AUTH_SECRET`** ebenfalls in der Passwort-App haben. Lohn- und Steuerdaten sind damit zusätzlich verschlüsselt und nach
   einem Verlust des Vercel-Kontos sonst nicht mehr lesbar. Zeigt Vercel den Wert nicht mehr an: nicht einfach ersetzen, Bescheid geben.
5. Prüfen, dass FileVault an ist (Systemeinstellungen → Datenschutz & Sicherheit).

Danach läuft es von selbst: Der Mac sieht alle drei Stunden nach und sichert, wenn der letzte Stand über 20 Stunden alt ist.
Ist er aus, wird es nachgeholt. Gelingt zwei Tage lang nichts, meldet er sich, sobald er wieder läuft.

## Mit Datenbank

Die Datensätze liegen bei Supabase (`docs/speicher-datenbank.md`). Die Sicherung hat dort einen eigenen Zugang `stundello_sicherung`, der nur lesen darf.
Sein Passwort erzeugt „Datensicherung einrichten" und legt es in den Schlüsselbund. Angelegt wird er mit einem Befehl im SQL-Editor, den das Fenster
in die Zwischenablage legt (nur die Prüfsumme, nicht das Passwort). Das Haupt-Passwort (`STUNDELLO_DATABASE_PASSWORD`) braucht die Sicherung nicht.
Zum Zurückholen in die Datenbank braucht man es: In Vercel ist es nicht lesbar. Fehlt es, in Supabase neu setzen, sofort in Vercel eintragen und neu ausrollen.
Gesichert wird dann
die Tabelle und aus dem Vercel-Speicher nur, was dort vermerkt ist. Beim Zurückholen in den Speicher zusätzlich `ZIEL_DATENBANK` und `ZIEL_DATENBANK_PASSWORT` setzen.
Ein alter Stand ohne Datenbank lässt sich so auch umziehen. Geprüft mit `scripts/sicherung-datenbank-check.mjs`, nur lokal.

## Was gilt

- **30 Tage:** ältere Stände werden gelöscht. Ein gelöschtes Konto verschwindet also spätestens 30 Tage später auch hier.
- **Nur Neues** wird geladen. Je Lauf fallen das Auflisten und das Geänderte an, also Cent-Beträge.
- **Verlust fällt auf:** Sind plötzlich mehr als die Hälfte der Einträge weg, meldet sich der Mac, ältere Stände bleiben.
- **Kein Augenblicksbild:** Wer genau während des Laufs etwas ändert, ist je Eintrag mit altem oder neuem Stand dabei.
- Verloren gehen kann, was seit dem letzten Lauf dazukam, also bis zu einem Tag. War der Mac länger aus, entsprechend mehr.

## Zurückholen

Im Projektordner (`npm ci`), Schlüssel kommen aus dem Schlüsselbund. Auf einem anderen Mac vorher
`SICHERUNG_SCHLUESSEL` aus der Passwort-App setzen.

```
node scripts/sicherung.mjs liste
node scripts/sicherung.mjs pruefen

# in einen Ordner, ohne etwas anzufassen
node scripts/sicherung.mjs zurueck --nach=$HOME/stundello-zurueck

# in den Speicher: erst zählen, dann ohne --probe
read -s "ZIEL_TOKEN?Schlüssel des Zielspeichers: "; echo; export ZIEL_TOKEN
node scripts/sicherung.mjs zurueck --in-den-speicher --probe
```

- Ohne weitere Angabe wird **nur ergänzt, was fehlt**. Nichts wird gelöscht.
- `--stand=2026-12-28T10-30-00Z` nimmt einen älteren Stand, `--nur=tmax/users/` nur einen Teil.
- `--ueberschreiben` ersetzt auch Vorhandenes. In den echten Speicher nur mit Stefans Ja.
- Inzwischen gelöschte Konten kämen mit zurück und müssen danach wieder gelöscht werden.
- Der Ordner ist unverschlüsselt: nach Gebrauch löschen. Mit ihm läuft die App auch ganz ohne Vercel:
  `SCHIFTA_DATA_BACKEND=file SCHIFTA_DATA_DIR=<Ordner>`.

## Ausschalten

`launchctl bootout gui/$(id -u)/de.stundello.sicherung` und `~/Library/LaunchAgents/de.stundello.sicherung.plist` löschen.

## Offen

- Eingerichtet am 28.12.2026, 12:09 Uhr auf Stefans Mac: 695 Einträge aus dem echten Speicher, alle geprüft lesbar.
  Noch nicht belegt: der tägliche Lauf von selbst und das Zurückholen in den echten Speicher (nur gegen eine Nachbildung,
  `node scripts/sicherung-check.mjs`).
- Vor den ersten echten Kunden den Schlüssel der Sicherung tauschen: `security delete-generic-password -a stundello -s
  stundello-sicherung-schluessel`, `~/Stundello-Sicherung` löschen, neu einrichten.
- Vor den ersten echten Kunden: `/datenschutz` und `/daten` nennen nur Vercel als Ort und Löschen binnen 30 Tagen. Dort fehlt die
  verschlüsselte Kopie beim Anbieter in Deutschland und dass sie bis zu 30 Tage länger besteht. Ebenso im AV-Vertrag.
- Der Schlüssel zum Speicher darf auch schreiben; einen reinen Leseschlüssel haben wir bei Vercel Blob nicht gefunden.
  Er liegt im Schlüsselbund und, für das Vercel-Team lesbar, in den Variablen für Development.
