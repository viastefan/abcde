#!/bin/zsh
# Doppelklick: holt den neuesten Stand von main, baut die App und schickt sie auf das gekoppelte iPhone.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
echo "Hole den neuesten Stand …"
git pull --ff-only 2>&1 | tail -1
cd ios || exit 1
# Projektdatei neu erzeugen, damit neue Dateien und Bilder dabei sind.
if command -v xcodegen >/dev/null 2>&1; then xcodegen generate >/dev/null 2>&1 && echo "Projektdatei erneuert."; fi
echo "Baue und installiere, das dauert ein paar Minuten …"
./auf-iphone.sh
echo
echo "Fertig. Dieses Fenster kann zu."
