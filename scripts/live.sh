#!/usr/bin/env bash
# Stellt den Stand von main einmal live. Sonst baut Vercel bei keinem Push (Kosten, Stefan 27.12.2026).
# Ablauf: automatische Deployments an, pushen (genau ein Build), WARTEN bis der Build fertig ist, wieder aus, pushen (kein Build).
# Meldet Vercel "Canceled by Ignored Build Step", steht im Vercel-Projekt eine Sperre (Settings, "Ignored Build Step").
# Gibt Stefan sie fuer genau diesen einen Push frei, mit "--sperre-auf" starten: dann steht fuer den einen Build
# "ignoreCommand" in vercel.json, danach ist sie wieder zu. Ohne seine ausdrueckliche Freigabe: nicht umgehen, sagen und warten.
# Nur ausfuehren, wenn Stefan ausdruecklich "live" sagt.
set -euo pipefail
export SPERRE_AUF=""; [ "${1:-}" = "--sperre-auf" ] && SPERRE_AUF=1
cd "$(git rev-parse --show-toplevel)"
[ -z "$(git status --porcelain)" ] || { echo "Erst alles committen."; exit 1; }
schalte() {
  node -e 'const f="vercel.json",fs=require("fs"),d=JSON.parse(fs.readFileSync(f,"utf8"));d.git={...d.git,deploymentEnabled:process.argv[1]==="an"?{main:true,"**":false}:false};delete d.ignoreCommand;if(process.argv[1]==="an"&&process.env.SPERRE_AUF)d.ignoreCommand="exit 1";fs.writeFileSync(f,JSON.stringify(d,null,2)+"\n")' "$1"
}
git fetch origin main
git merge-base --is-ancestor origin/main HEAD || git pull --rebase origin main
schalte an
git commit -m "Live stellen" vercel.json
git push origin HEAD:main
SHA="$(git rev-parse HEAD)"
echo "Ein Build laeuft, warte auf Vercel."
STAND=pending; TEXT=""
for _ in $(seq 1 60); do
  sleep 15
  IFS=$'\t' read -r STAND TEXT < <(gh api "repos/{owner}/{repo}/commits/$SHA/status" --jq '[.statuses[]|select(.context|startswith("Vercel"))][0]|[(.state//"pending"),(.description//"")]|@tsv' 2>/dev/null || echo pending) || true
  [ "${STAND:-pending}" = pending ] || break
done
schalte aus
git commit -m "Automatische Deployments wieder aus" vercel.json
git fetch origin main
git merge-base --is-ancestor origin/main HEAD || git pull --rebase origin main
git push origin HEAD:main
echo "Vercel: ${STAND:-pending} ${TEXT:-}"
case "${TEXT:-}" in *[Cc]ancel*|*[Ii]gnored*) echo "ACHTUNG: Der Build wurde abgebrochen, die Seite ist NICHT neu."; exit 1;; esac
[ "${STAND:-}" = success ] && echo "main ist live."
