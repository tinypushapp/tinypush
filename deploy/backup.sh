#!/usr/bin/env bash
# Nightly Postgres backup to S3 (cron as root, see DEPLOY.md). Needs an
# instance role allowed to s3:PutObject on BACKUP_S3_URI.
set -euo pipefail
cd /opt/tinypush
set -a; . ./.env; set +a

stamp=$(date -u +%Y-%m-%dT%H%M%SZ)
file="backups/tinypush-$stamp.dump"
sudo -u postgres pg_dump -d tinypush -Fc > "$file"
aws s3 cp "$file" "$BACKUP_S3_URI/tinypush-$stamp.dump" --only-show-errors
find backups -name '*.dump' -mtime +"${BACKUP_KEEP_LOCAL_DAYS:-3}" -delete
echo "backup ok: $file"
