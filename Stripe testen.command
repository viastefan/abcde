#!/bin/zsh
# Doppelklick: Testkauf mit Karte und Lastschrift bei Stripe, nur Spielgeld. Ändert nichts an Stundello. Anleitung: docs/stripe.md
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"

ENDE() { echo; echo "$1"; read -k1 "?Taste drücken zum Schließen."; exit ${2:-1}; }
command -v npm >/dev/null 2>&1 || { open "https://nodejs.org/de/download"; ENDE "Es fehlt Node.js. Version „LTS“ installieren, dann diese Datei noch einmal doppelklicken."; }
STAND=$(shasum package-lock.json | cut -d' ' -f1)
if [ ! -d node_modules ] || [ "$(cat node_modules/.stand 2>/dev/null)" != "$STAND" ]; then
  echo "Pakete werden geladen, das dauert beim ersten Mal ein bis zwei Minuten."
  npm install --no-audit --no-fund || ENDE "Das hat nicht geklappt. Schick mir ein Bild von diesem Fenster."
  echo "$STAND" > node_modules/.stand
fi

echo "Testschlüssel einfügen (Stripe, Testumgebung, Entwickler, API-Schlüssel, „Geheimer Schlüssel“, beginnt mit sk_test_)."
echo "Er bleibt unsichtbar und wird nicht gespeichert."
read -rs "K?Schlüssel: "; echo
STRIPE_TEST_KEY="${K//[[:space:]\"]/}" npx --yes tsx scripts/stripe-testkauf.ts || ENDE "Es ist nichts kaputt, Stundello wurde nicht verändert."
ENDE "Fertig. Sag mir einfach „Testkauf bestanden“." 0
