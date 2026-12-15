#!/bin/zsh
# Doppelklick: startet die Website auf diesem Mac unter http://localhost:3100
# Jede Änderung im Ordner ist sofort im Browser zu sehen. Beenden: dieses Fenster schließen.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"
PORT=3100

if ! command -v npm >/dev/null 2>&1; then
  echo "Es fehlt Node.js. Ich öffne die Seite: Version „LTS“ laden, installieren, dann diese Datei noch einmal doppelklicken."
  open "https://nodejs.org/de/download"
  read -k1 "?Taste drücken zum Schließen."
  exit 1
fi

if curl -s -o /dev/null "http://localhost:$PORT"; then
  echo "Läuft schon."
  open "http://localhost:$PORT"
  exit 0
fi

# Pakete nur holen, wenn sie fehlen oder sich geändert haben.
STAND=$(shasum package-lock.json | cut -d' ' -f1)
if [ ! -d node_modules ] || [ "$(cat node_modules/.stand 2>/dev/null)" != "$STAND" ]; then
  echo "Pakete werden geladen, das dauert beim ersten Mal ein bis zwei Minuten."
  npm install --no-audit --no-fund || { read -k1 "?Das hat nicht geklappt. Schick mir ein Bild von diesem Fenster."; exit 1; }
  echo "$STAND" > node_modules/.stand
fi

( until curl -s -o /dev/null "http://localhost:$PORT"; do sleep 1; done; open "http://localhost:$PORT" ) &
echo "Website startet: http://localhost:$PORT"
WATCHPACK_POLLING=800 NEXT_TELEMETRY_DISABLED=1 npx next dev -p $PORT
