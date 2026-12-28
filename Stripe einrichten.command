#!/bin/zsh
# Doppelklick, nur durch Stefan: verbindet das ECHTE Stripe-Konto mit Stundello. Anleitung: docs/stripe.md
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

echo "Zuerst Vercel. Wenn sich der Browser öffnet, dort anmelden."
npx --yes vercel whoami >/dev/null 2>&1 || npx --yes vercel login || ENDE "Die Anmeldung bei Vercel hat nicht geklappt."
ORDNER="$(mktemp -d)"; trap 'rm -rf "$ORDNER"' EXIT
npx --yes vercel link --yes --scope festag --project stundello --cwd "$ORDNER" >/dev/null 2>&1 || ENDE "Das Vercel-Projekt stundello ließ sich nicht finden. Es wurde nichts geändert."

echo "Live-Schlüssel einfügen (Stripe, Entwickler, API-Schlüssel, „Geheimer Schlüssel“, beginnt mit sk_live_). Er bleibt unsichtbar."
read -rs "K?Schlüssel: "; echo
STRIPE_LIVE_KEY="${K//[[:space:]\"]/}" VERCEL_ORDNER="$ORDNER" npx --yes tsx scripts/stripe-einrichten.ts || ENDE "Bitte noch einmal starten, sobald das geklärt ist."
ENDE "Du kannst dieses Fenster schließen." 0
