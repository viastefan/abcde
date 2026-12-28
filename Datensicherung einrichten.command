#!/bin/zsh
# Doppelklick: richtet die tägliche, verschlüsselte Datensicherung auf diesem Mac ein und macht gleich die erste.
# Beliebig oft wiederholbar (auch um das Skript zu erneuern). Anleitung: docs/datensicherung.md
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"
umask 077

ENDE() { echo; echo "$1"; read -k1 "?Taste drücken zum Schließen."; exit ${2:-1}; }
command -v npm >/dev/null 2>&1 || { open "https://nodejs.org/de/download"; ENDE "Es fehlt Node.js. Version „LTS“ installieren, dann diese Datei noch einmal doppelklicken."; }

PROG="$HOME/Library/Application Support/Stundello-Sicherung"
ABLAGE="$HOME/Stundello-Sicherung"
DIENST="de.stundello.sicherung"
PLIST="$HOME/Library/LaunchAgents/$DIENST.plist"

HOLE() { security find-generic-password -a stundello -s "$1" -w 2>/dev/null; }
# Über die Eingabe statt als Argument, damit der Wert nicht in der Prozessliste steht.
MERKE() { printf 'add-generic-password -U -a stundello -s "%s" -w "%s"\n' "$1" "$2" | security -i >/dev/null 2>&1; [ "$(HOLE "$1")" = "$2" ]; }

# 1. Programm an einen festen Ort, unabhängig vom Projektordner
mkdir -p "$PROG" "$ABLAGE" "$HOME/Library/LaunchAgents"
cp scripts/sicherung.mjs "$PROG/sicherung.mjs" || ENDE "Das Programm ließ sich nicht kopieren."
echo '{"private":true,"type":"module","dependencies":{"@vercel/blob":"2.9.0","postgres":"3.4.12"}}' > "$PROG/package.json"
( cd "$PROG" && npm install --no-audit --no-fund --silent ) || ENDE "Ein Baustein ließ sich nicht laden. Internet prüfen und noch einmal."
cat > "$PROG/lauf.sh" <<'LAUF'
#!/bin/zsh
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  osascript -e 'display notification "Node.js fehlt, es wird nichts gesichert." with title "Stundello Datensicherung"'
  exit 1
fi
exec node sicherung.mjs "$@"
LAUF
chmod 700 "$PROG/lauf.sh"

# 2. Schlüssel zum Speicher, wird sofort geprüft und erst dann gespeichert
PASST() { SICHERUNG_TOKEN="$1" "$PROG/lauf.sh" verbindung; }
if [ -n "$(HOLE stundello-sicherung-token)" ]; then
  echo "Ein Schlüssel zum Speicher ist schon hinterlegt, ich prüfe ihn."
  PASST "$(HOLE stundello-sicherung-token)" && GUT=j
fi
until [ "$GUT" = "j" ]; do
  echo
  echo "Schlüssel des Speichers stundello-privat einfügen (SICHERUNG_READ_WRITE_TOKEN aus Vercel)."
  echo "Genau einmal Cmd+V, dann Enter. Du siehst dabei nichts, das ist richtig so. Abbrechen: Ctrl+C."
  read -rs "T?Schlüssel: " || ENDE "Abgebrochen."; echo
  T="${T//[[:space:]\"]/}"
  T="${T#SICHERUNG_READ_WRITE_TOKEN=}"
  [ -n "$T" ] && PASST "$T" || continue
  MERKE stundello-sicherung-token "$T" || ENDE "Der Schlüsselbund hat den Schlüssel nicht angenommen."
  GUT=j
done
unset T

# 3. Eigener Zugang zur Datenbank bei Supabase, der nur lesen darf (docs/datensicherung.md). Sein Passwort entsteht hier und bleibt im Schlüsselbund.
PROJEKT="tdrdiwrmrppqmhqalhnb"
DBURL="postgresql://stundello_sicherung.$PROJEKT@aws-1-eu-central-1.pooler.supabase.com:6543/postgres"
DBPASST() { SICHERUNG_DATENBANK="$DBURL" SICHERUNG_DATENBANK_PASSWORT="$(HOLE stundello-sicherung-datenbank-passwort)" "$PROG/lauf.sh" datenbank; }
GUT=n
if [[ "$(HOLE stundello-sicherung-datenbank-passwort)" =~ '^[0-9a-f]{64}$' ]]; then
  echo "Den Zugang zur Datenbank gibt es schon, ich prüfe ihn."
  DBPASST && GUT=j
else
  MERKE stundello-sicherung-datenbank-passwort "$(openssl rand -hex 32)" || ENDE "Der Schlüsselbund hat das Passwort nicht angenommen."
fi
until [ "$GUT" = "j" ]; do
  SICHERUNG_DATENBANK_PASSWORT="$(HOLE stundello-sicherung-datenbank-passwort)" "$PROG/lauf.sh" zugang-sql | pbcopy
  echo
  echo "Jetzt bekommt die Sicherung ihren Zugang zur Datenbank. Der Befehl dafür liegt schon in der Zwischenablage."
  echo "Gleich öffnet sich Supabase im Browser. Dort in das leere Feld klicken, Cmd+V, dann unten rechts auf Run."
  read -r "?Enter öffnet Supabase. " || ENDE "Abgebrochen."
  open "https://supabase.com/dashboard/project/$PROJEKT/sql/new"
  read -r "?Steht dort „Success“? Dann hier Enter drücken. " || ENDE "Abgebrochen."
  DBPASST && GUT=j
done
MERKE stundello-sicherung-datenbank "$DBURL" || ENDE "Der Schlüsselbund hat die Adresse nicht angenommen."

# 4. Schlüssel der Sicherung
if [ -z "$(HOLE stundello-sicherung-schluessel)" ]; then
  if [ -d "$ABLAGE/staende" ] && [ -n "$(ls "$ABLAGE/staende")" ]; then
    echo "Hier liegt schon eine Sicherung. Bitte ihren Schlüssel aus deiner Passwort-App einfügen."
    read -rs "S?Schlüssel der Sicherung: "; echo
    S="${S//[[:space:]\"]/}"
  else
    S="$(openssl rand -hex 32)"
    echo
    echo "Das ist der Schlüssel deiner Sicherung. Ohne ihn kann sie niemand öffnen, auch du nicht:"
    echo
    echo "    $S"
    echo
    echo "Bitte JETZT in deiner Passwort-App speichern, Name „Stundello Datensicherung“. Nicht in einen Chat, nicht als Foto."
    read -r "OK?Wenn er gespeichert ist, ja eintippen: "
    [ "${OK:l}" = "ja" ] || ENDE "Abgebrochen, es wurde nichts eingerichtet."
    clear; printf '\e[3J'
  fi
  [[ "$S" =~ '^[0-9a-fA-F]{64}$' ]] || ENDE "Das ist kein Schlüssel einer Sicherung (64 Zeichen)."
  MERKE stundello-sicherung-schluessel "$S" || ENDE "Der Schlüsselbund hat den Schlüssel nicht angenommen."
  unset S
fi

# 5. Erste Sicherung und Prüfung
echo "Die erste Sicherung läuft …"
"$PROG/lauf.sh" sichern && "$PROG/lauf.sh" pruefen || ENDE "Das hat nicht geklappt. Schick mir ein Bild von diesem Fenster. Der tägliche Lauf ist noch nicht eingeschaltet."

# 6. Täglich von selbst: alle drei Stunden nachsehen, ob eine Sicherung fällig ist
cat > "$PLIST" <<PLISTE
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$DIENST</string>
  <key>ProgramArguments</key><array><string>$PROG/lauf.sh</string><string>sichern</string><string>--wenn-faellig</string></array>
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>10800</integer>
  <key>ProcessType</key><string>Background</string>
  <key>StandardOutPath</key><string>$PROG/protokoll.txt</string>
  <key>StandardErrorPath</key><string>$PROG/protokoll.txt</string>
</dict></plist>
PLISTE
launchctl bootout "gui/$(id -u)/$DIENST" 2>/dev/null
sleep 1 # sonst kann der alte Lauf noch nicht ganz abgemeldet sein
launchctl bootstrap "gui/$(id -u)" "$PLIST" || ENDE "Die erste Sicherung ist da, aber der tägliche Lauf ließ sich nicht einschalten."
ENDE "Fertig. Ab jetzt wird jeden Tag gesichert, sobald dieser Mac an ist. Ablage: $ABLAGE" 0
