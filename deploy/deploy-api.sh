#!/usr/bin/env bash
# Builds the API + worker release on this machine, uploads it and runs
# deploy.sh on the server (migrate, switch, restart, auto-rollback).
#   DEPLOY_HOST=ubuntu@<ip> npm run deploy:api
# Settings can also live in deploy/.deploy.env (gitignored):
#   DEPLOY_HOST=ubuntu@1.2.3.4
#   DEPLOY_SSH_KEY=~/.ssh/tinypush-deploy     (optional)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[ -f deploy/.deploy.env ] && { set -a; . deploy/.deploy.env; set +a; }
: "${DEPLOY_HOST:?set DEPLOY_HOST=user@host (or put it in deploy/.deploy.env)}"
SSH_OPTS=(-o BatchMode=yes)
[ -n "${DEPLOY_SSH_KEY:-}" ] && SSH_OPTS+=(-i "${DEPLOY_SSH_KEY/#\~/$HOME}")

REV=$(git rev-parse --short=12 HEAD)
if [ -n "$(git status --porcelain -- apps/api package-lock.json)" ]; then
	echo "!! apps/api has uncommitted changes; the release will be labelled $REV-dirty"
	REV="$REV-dirty"
fi
ID="$(date -u +%Y%m%d%H%M%S)-$REV"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

echo "==> building $ID"
npm run build -w @tinypush/api >/dev/null

echo "==> assembling release (production dependencies only)"
mkdir -p "$WORK/release/apps/api"
cp package.json package-lock.json "$WORK/release/"
cp apps/api/package.json "$WORK/release/apps/api/"
(cd "$WORK/release" && npm ci -w @tinypush/api --include-workspace-root=false \
	--omit=dev --ignore-scripts --no-audit --no-fund >/dev/null)
cp -r apps/api/dist apps/api/drizzle "$WORK/release/apps/api/"
echo "$ID" > "$WORK/release/REVISION"
tar -czf "$WORK/tinypush-api.tar.gz" -C "$WORK/release" .
echo "    $(du -h "$WORK/tinypush-api.tar.gz" | cut -f1) bundle"

echo "==> uploading to $DEPLOY_HOST"
scp "${SSH_OPTS[@]}" -q "$WORK/tinypush-api.tar.gz" "$DEPLOY_HOST:/opt/tinypush/tinypush-api.tar.gz"

echo "==> deploying on server"
ssh "${SSH_OPTS[@]}" "$DEPLOY_HOST" "/opt/tinypush/deploy.sh /opt/tinypush/tinypush-api.tar.gz '$ID'"
