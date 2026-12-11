#!/usr/bin/env bash
# Pushes server config (deploy/: systemd units, Caddyfile, postgresql.conf,
# scripts) and re-runs bootstrap.sh, which is safe to repeat and never
# touches .env or data. Use for first setup and after changing deploy/.
#   DEPLOY_HOST=ubuntu@<ip> npm run deploy:server
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$ROOT/deploy/.deploy.env" ] && { set -a; . "$ROOT/deploy/.deploy.env"; set +a; }
: "${DEPLOY_HOST:?set DEPLOY_HOST=user@host (or put it in deploy/.deploy.env)}"
SSH_OPTS=()
[ -n "${DEPLOY_SSH_KEY:-}" ] && SSH_OPTS+=(-i "${DEPLOY_SSH_KEY/#\~/$HOME}")
USER_PART="${DEPLOY_HOST%@*}"
[ "$USER_PART" = "$DEPLOY_HOST" ] && USER_PART=$(ssh "${SSH_OPTS[@]}" "$DEPLOY_HOST" whoami)

echo "==> uploading deploy/ to $DEPLOY_HOST"
scp "${SSH_OPTS[@]}" -q -r "$ROOT/deploy" "$DEPLOY_HOST:~/tinypush-deploy"
echo "==> running bootstrap (sudo)"
ssh -t "${SSH_OPTS[@]}" "$DEPLOY_HOST" "cd ~/tinypush-deploy && sudo ./bootstrap.sh $USER_PART && rm -rf ~/tinypush-deploy"
