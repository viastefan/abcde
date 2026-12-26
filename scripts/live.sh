#!/usr/bin/env bash
# Stellt den Stand von main einmal live. Sonst baut Vercel bei keinem Push (Kosten, Stefan 27.12.2026).
# Ablauf: automatische Deployments an, pushen (genau ein Build), gleich wieder aus, pushen (kein Build).
# Nur ausfuehren, wenn Stefan ausdruecklich "live" sagt.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
[ -z "$(git status --porcelain)" ] || { echo "Erst alles committen."; exit 1; }
schalte() {
  node -e 'const f="vercel.json",fs=require("fs"),d=JSON.parse(fs.readFileSync(f,"utf8"));d.git={...d.git,deploymentEnabled:process.argv[1]==="an"?{main:true,"**":false}:false};fs.writeFileSync(f,JSON.stringify(d,null,2)+"\n")' "$1"
}
git pull --rebase origin main
schalte an
git commit -m "Live stellen" vercel.json
git push origin HEAD:main
schalte aus
git commit -m "Automatische Deployments wieder aus" vercel.json
git pull --rebase origin main
git push origin HEAD:main
echo "Ein Build laeuft. Danach ist main live."
