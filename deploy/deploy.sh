#!/usr/bin/env bash
# Runs on the EC2 host (CI calls it over SSH after uploading a bundle).
#   deploy.sh <bundle.tar.gz> <release-id>   install, migrate, switch, restart
#   deploy.sh --rollback [release-id]        switch back (default: previous)
set -euo pipefail
ROOT=/opt/tinypush
KEEP=5
cd "$ROOT"

restart_and_check() {
	sudo systemctl restart tinypush-api tinypush-worker
	for _ in $(seq 1 30); do
		if curl -fsS http://127.0.0.1:3000/healthz >/dev/null 2>&1; then
			echo "==> healthy: $(readlink current)"
			return 0
		fi
		sleep 1
	done
	echo "!! api did not become healthy" >&2
	journalctl -u tinypush-api -n 60 --no-pager >&2 || true
	return 1
}

if [ "${1:-}" = "--rollback" ]; then
	target="${2:-$(ls -1t releases | sed -n 2p)}"
	[ -d "releases/$target" ] || { echo "no release $target" >&2; exit 1; }
	ln -sfn "releases/$target" current
	restart_and_check
	exit
fi

BUNDLE="${1:?usage: deploy.sh <bundle.tar.gz> <release-id>}"
ID="${2:?release id}"
DIR="releases/$ID"
PREVIOUS=$(readlink current 2>/dev/null || true)

echo "==> unpacking $ID"
rm -rf "$DIR" && mkdir -p "$DIR"
tar -xzf "$BUNDLE" -C "$DIR"
rm -f "$BUNDLE"

echo "==> migrating"
(
	set -a; . "$ROOT/.env"; set +a
	cd "$DIR/apps/api" && node dist/scripts/migrate.js
)

echo "==> switching to $ID"
ln -sfn "$DIR" current
if ! restart_and_check; then
	if [ -n "$PREVIOUS" ]; then
		echo "==> rolling back to $PREVIOUS" >&2
		ln -sfn "$PREVIOUS" current
		restart_and_check || true
	fi
	exit 1
fi

# Keep the newest $KEEP releases for rollbacks.
ls -1t releases | tail -n +$((KEEP + 1)) | while read -r old; do rm -rf "releases/$old"; done
