#!/bin/zsh
# Baut die App und schickt sie ohne Kabel auf das gekoppelte iPhone (Netzwerk), startet sie dort.
# Voraussetzung: einmal in Xcode > Window > Devices and Simulators beim iPhone „Connect via network“ einschalten.
# Gleiches Muster wie bei Festag (dort: ios/auf-iphone.sh).
cd "$(dirname "$0")"

# Projektdatei aus project.yml erzeugen, falls sie fehlt (XcodeGen, s. README).
if [ ! -d Stundello.xcodeproj ]; then
  if command -v xcodegen >/dev/null 2>&1; then
    xcodegen generate
  else
    echo "XcodeGen fehlt:  brew install xcodegen   — danach dieses Skript erneut starten."
    exit 1
  fi
fi

DEV="${1:-$(xcrun devicectl list devices 2>/dev/null | awk '/connected|available/ {print $3; exit}')}"
# Schlägt der Bau fehl, wird NICHT installiert: sonst landet still der alte Stand auf dem iPhone.
LOG=$(xcodebuild -project Stundello.xcodeproj -scheme Stundello -destination 'generic/platform=iOS' -derivedDataPath build-dev -allowProvisioningUpdates build 2>&1)
if ! echo "$LOG" | grep -q "BUILD SUCCEEDED"; then
  echo "BAU FEHLGESCHLAGEN, nichts installiert:"
  echo "$LOG" | grep -E "error:" | sort -u | head -8
  exit 1
fi
echo "Bau erfolgreich."
xcrun devicectl device install app --device "$DEV" build-dev/Build/Products/Debug-iphoneos/Stundello.app
xcrun devicectl device process launch --terminate-existing --device "$DEV" de.stundello.app
