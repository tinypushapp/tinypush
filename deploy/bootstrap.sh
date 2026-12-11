#!/usr/bin/env bash
# One-time EC2 setup (Ubuntu 24.04), no Docker: Node 22, Postgres 18, Caddy,
# systemd units. Run from the repo's deploy/ folder copied to the server:
#   cd ~/deploy && sudo ./bootstrap.sh <deploy-user>     (e.g. ubuntu)
set -euo pipefail
DEPLOY_USER="${1:?usage: bootstrap.sh <deploy-user>}"
cd "$(dirname "$0")"

apt-get update
apt-get install -y ca-certificates curl gnupg unzip debian-keyring debian-archive-keyring apt-transport-https

# Node.js 22 (NodeSource)
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs

# PostgreSQL 18 (PGDG)
install -d /usr/share/postgresql-common/pgdg
curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(. /etc/os-release && echo "$VERSION_CODENAME")-pgdg main" \
	> /etc/apt/sources.list.d/pgdg.list
# Caddy
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y postgresql-18 caddy

# AWS CLI (backups)
if ! command -v aws >/dev/null; then
	curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-$(uname -m).zip" -o /tmp/awscli.zip
	unzip -q /tmp/awscli.zip -d /tmp && /tmp/aws/install && rm -rf /tmp/aws /tmp/awscli.zip
fi

# 2 GB swap: headroom for spikes on a 1 GB instance.
if ! swapon --show | grep -q .; then
	fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
	echo '/swapfile none swap sw 0 0' >> /etc/fstab
	sysctl -w vm.swappiness=10 && echo 'vm.swappiness=10' > /etc/sysctl.d/99-tinypush.conf
fi

# Postgres: tuning + database. Password goes into /opt/tinypush/.env.
install -m 644 postgresql.conf /etc/postgresql/18/main/conf.d/tinypush.conf
systemctl restart postgresql
if ! sudo -u postgres psql -tAc "select 1 from pg_roles where rolname='tinypush'" | grep -q 1; then
	PGPASS=$(openssl rand -hex 24)
	sudo -u postgres psql -c "create role tinypush login password '$PGPASS'"
	sudo -u postgres psql -c "create database tinypush owner tinypush"
	echo "Postgres password (put it in DATABASE_URL in /opt/tinypush/.env): $PGPASS"
fi

# Service user, folders. The deploy user writes releases; the service user runs them.
id tinypush >/dev/null 2>&1 || useradd --system --home /opt/tinypush --shell /usr/sbin/nologin tinypush
usermod -aG tinypush "$DEPLOY_USER"
install -d -o "$DEPLOY_USER" -g tinypush -m 755 /opt/tinypush /opt/tinypush/releases /opt/tinypush/backups
install -d -o tinypush -g tinypush -m 775 /var/log/tinypush
install -m 755 -o "$DEPLOY_USER" deploy.sh backup.sh /opt/tinypush/
if [ ! -f /opt/tinypush/.env ]; then
	install -m 640 -o root -g tinypush .env.production.example /opt/tinypush/.env
fi

# systemd units + Caddy
install -m 644 systemd/tinypush-api.service systemd/tinypush-worker.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable tinypush-api tinypush-worker
install -m 644 Caddyfile /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy

# Let the deploy user restart only these services, without a password.
cat > /etc/sudoers.d/tinypush <<SUDO
$DEPLOY_USER ALL=(root) NOPASSWD: /usr/bin/systemctl restart tinypush-api, /usr/bin/systemctl restart tinypush-worker, /usr/bin/systemctl restart tinypush-api tinypush-worker, /usr/bin/systemctl status tinypush-api, /usr/bin/systemctl status tinypush-worker
SUDO
chmod 440 /etc/sudoers.d/tinypush

echo
echo "Next: sudo nano /opt/tinypush/.env (DATABASE_URL, secrets), then run the deploy workflow."
