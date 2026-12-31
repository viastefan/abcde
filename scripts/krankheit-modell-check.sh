#!/bin/bash
# Geht wirklich nichts zu Krankheit oder Unfall an ein Sprachmodell? Eigener Server mit eigener leerer Ablage und einer Attrappe statt des Modells.
# Kein Aufruf verlässt den Rechner, der Schlüssel ist erfunden.   bash scripts/krankheit-modell-check.sh [anderes-skript.mjs …]
cd "$(dirname "$0")/.." || exit 1
exec 9>/tmp/agenten-server.lock; flock 9
PORT=${PORT:-3120}; D=$(mktemp -d /tmp/daten-XXXX); export MODELL_LOG="$D/modell.log"; touch "$MODELL_LOG"
SCHIFTA_OTP_DEV_ECHO=1 SCHIFTA_RATELIMIT_MULTIPLIER=1000 SCHIFTA_DATA_BACKEND=file SCHIFTA_DATA_DIR=$D AUTH_SECRET=lokal-nur-zum-pruefen-0123456789abcdef ANTHROPIC_API_KEY=attrappe-kein-echter-schluessel \
  NEXT_PUBLIC_APP_URL=http://localhost:$PORT NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS="--max-old-space-size=2200 --require $PWD/scripts/modell-attrappe.cjs" npx next dev -p "$PORT" > "${SERVER_LOG:-/tmp/krankheit-server.log}" 2>&1 &
P=$!; for i in $(seq 1 90); do curl -s -o /dev/null "http://localhost:$PORT/api/version" && break; sleep 1; done
export BASE=http://localhost:$PORT DATA=$D E2E_DATA_DIR=$D; R=0
for s in "${@:-scripts/krankheit-modell-check.mjs}"; do timeout "${ZEIT:-900}" node "$s" || R=1; done
pkill -P $P; kill $P 2>/dev/null; rm -rf "$D"; exit $R
