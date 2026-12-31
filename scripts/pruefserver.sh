#!/bin/bash
# Prüf-Server auf dem eigenen Rechner: der aktuelle Stand mit eigener, leerer Ablage, ganz ohne Vercel und ohne echte Daten.
# Gebraucht von den Klick-Prüfungen (.github/workflows/klick.yml). Läuft, bis er beendet wird.
#   bash scripts/pruefserver.sh [Port]
PORT=${1:-3113}; DATA=${SCHIFTA_DATA_DIR:-/tmp/stundello-daten}
mkdir -p "$DATA"
export SCHIFTA_OTP_DEV_ECHO=1 SCHIFTA_DATA_BACKEND=file SCHIFTA_DATA_DIR="$DATA" NODE_OPTIONS= NEXT_TELEMETRY_DISABLED=1
export AUTH_SECRET=lokal-nur-zum-pruefen-0123456789abcdef NEXT_PUBLIC_APP_URL=${ADRESSE:-http://localhost:$PORT}
nohup npx next dev -p "$PORT" -H 0.0.0.0 > /tmp/pruefserver.log 2>&1 &
for i in $(seq 1 60); do curl -s -o /dev/null "http://localhost:$PORT/api/version" && break; sleep 2; done
# Was die App als Erstes fragt, schon einmal übersetzen: sonst wartet sie dort lange.
C=/tmp/pruefserver.keks; rm -f $C
curl -s -c $C -X POST -H 'Content-Type: application/json' -d '{"as":"admin"}' "http://localhost:$PORT/api/auth/demo"; echo
for p in company profile shifts tasks schedule sites notifications notifications?box=inbox admin/overview admin/calendar ausfall greeting wissen region chat ai/ask connectors connectors/activity company/tarif staff keys devices materials forms incidents complaints absences corrections admin/corrections services onsite?site=Praxis%20Dr.%20Sommer rooms?only=Praxis%20Dr.%20Sommer ratings documents contracts invoices timesheet agreements employment protection autopilot live object-icon walkthroughs focus wages; do
  printf '%s ' "$p:$(curl -s -m 60 -b $C -o /dev/null -w '%{http_code}' "http://localhost:$PORT/api/$p")"
done; echo
