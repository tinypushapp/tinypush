# Deploying tinypush

```text
                    Cloudflare (DNS, TLS, CDN, WAF)
    tinypush.app ──► Worker assets: apps/landing  (static)
console.tinypush.app ──► Worker assets: apps/web      (SPA)
api.tinypush.app ──► proxied ──► EC2 :443  (no Docker, all native)
                                  ├─ caddy             TLS + reverse proxy (SSE unbuffered)
                                  ├─ tinypush-api      systemd, node, :3000 on localhost
                                  ├─ tinypush-worker   systemd, node (self-supervised)
                                  └─ postgresql 18     localhost only
```

Approximate memory at idle: API ~65 MB, worker ~60 MB, Postgres ~180 MB
with the bundled tuning, Caddy ~20 MB. It fits on a 1 GB `t4g.micro` with the 2 GB swap that bootstrap adds.

## Commands

Deploys are manual, run from your machine at the repo root:

| Command                  | Deploys                    | How                                                          |
| ------------------------ | -------------------------- | ------------------------------------------------------------ |
| `npm run deploy:api`     | API + worker → EC2         | builds a release locally, uploads it, runs `deploy.sh` there |
| `npm run deploy:web`     | dashboard → Cloudflare     | `vite build` (reads `apps/web/.env.production`) + `wrangler` |
| `npm run deploy:landing` | landing → Cloudflare       | `astro build` + `wrangler`                                   |
| `npm run deploy:all`     | all three, API first       |                                                              |
| `npm run deploy:server`  | server config in `deploy/` | uploads `deploy/`, re-runs `bootstrap.sh` (sudo)             |

Run `npm run lint && npm test` first; the deploy commands don't.

**One-time setup on your machine:**

- `cp deploy/.deploy.env.example deploy/.deploy.env` and set `DEPLOY_HOST`
  (and `DEPLOY_SSH_KEY` if not your default key). The file is gitignored.
- `npx wrangler login` once, so the Cloudflare deploys can use your account.
- Check `apps/web/.env.production` (`VITE_API_URL`). The landing page links to
  `https://console.tinypush.app` unless `PUBLIC_DASHBOARD_URL` is set when building.

**What `deploy:api` does.** The release is built on your machine: compiled code
plus production `node_modules`. Everything is pure JS, so it runs on x86 or ARM
and comes to about 11 MB compressed. The server never runs `npm` or `tsc`. It's
labelled `<time>-<commit>`, plus `-dirty` if `apps/api` has uncommitted
changes. On the server, `deploy.sh` then:

1. unpacks it to `/opt/tinypush/releases/<id>/`
2. runs migrations (`node dist/scripts/migrate.js`)
3. points `/opt/tinypush/current` at it and restarts both services
4. checks `/healthz`. **If the API is not healthy within 30s it switches back
   to the previous release automatically.**
5. keeps the last 5 releases

## 1. AWS

Scripted with the AWS CLI. Run it once, after `aws configure` (or `aws login`) and
`aws configure set region <region>`:

```bash
npm run provision:aws                 # creates everything below, writes deploy/.deploy.env
npm run provision:aws -- ssh-ip       # your IP changed: re-point port 22 at it
```

It is safe to re-run. Override the defaults with `INSTANCE_TYPE`, `DISK_GB` or `AWS_REGION`.
The SSH key goes to `~/.ssh/tinypush-deploy`. The backup bucket is
`tinypush-backups-<account>-<region>`: set `BACKUP_S3_URI` in `.env` to it.
The script turns on termination protection and keeps the root volume if the
instance is terminated. It creates:

- **Instance:** Ubuntu 24.04, `t4g.micro` (1 GB, ARM, about $6/month on demand) by default. Use `INSTANCE_TYPE=t4g.small` if you need more headroom. The
  bundle is pure JS, so ARM (`t4g`, cheaper) works the same as x86.
- **Disk:** gp3, 20 GB. The script turns on daily EBS snapshots, keeping 3 (Data Lifecycle Manager),
  as a second backup.
- **Elastic IP** attached.
- **Security group:**
  - 22: from your IP only (key-only SSH, the EC2 default).
  - 80/443: **only from [Cloudflare's IP ranges](https://www.cloudflare.com/ips/).**
    With `TRUST_CF_CONNECTING_IP=true` (set in production) the API trusts
    `CF-Connecting-IP` for the rate-limit key; this firewall is what stops
    direct traffic from spoofing it. If you expose the origin without it, leave
    `TRUST_CF_CONNECTING_IP=false` and set `TRUST_PROXY` to your own proxy.
  - Nothing else. Postgres listens on localhost only.
- **IAM instance role** with `s3:PutObject` on the backup bucket.

## 2. Bootstrap the host (once)

With `deploy/.deploy.env` set up (see Commands):

```bash
npm run deploy:server
```

This installs Node 22, Postgres 18 (tuned for a small box), Caddy and the AWS
CLI. It also:

- adds 2 GB swap
- creates the `tinypush` service user and the `/opt/tinypush` and
  `/var/log/tinypush` folders
- installs the systemd units, Caddyfile and deploy scripts
- lets the `ubuntu` user restart only the two tinypush services without a
  password

It prints the generated Postgres password.

## 3. Configure (once)

```bash
ssh ubuntu@<ip>
sudo nano /opt/tinypush/.env
```

Set `DATABASE_URL` with the printed password, plus `JWT_SECRET`,
`ENCRYPTION_KEY` and `VAPID_SUBJECT` (generation commands are in the file).
If your API hostname isn't `api.tinypush.app`, edit `/etc/caddy/Caddyfile`
and `sudo systemctl reload caddy`. Log out and back in once so `ubuntu`
picks up the `tinypush` group, which lets it read `.env`.

**Sign-up and password reset emails** go through [Resend](https://resend.com). Add your
domain there, add the DNS records it shows (SPF and DKIM) in Cloudflare, and
wait for it to say verified. Then create an API key with sending access only and
set `RESEND_API_KEY`, `EMAIL_FROM` and `APP_URL` (the dashboard's address, used in
the links). Keep the quotes around `EMAIL_FROM`:
the deploy and backup scripts load this file in bash. Leave click tracking off,
since it would route reset links through Resend. Without these settings, emails
are written to the worker's log and nobody receives them, so new users can't
finish signing up. The log also then holds working links.

Keep a copy of `.env` in your password manager. **Losing `ENCRYPTION_KEY`
makes every project's web-push keys unreadable**; losing `JWT_SECRET` only
logs everyone out.

## 4. Cloudflare

- DNS: `api` → A record → Elastic IP, **proxied**.
- SSL/TLS mode: **Full (strict)**. Caddy gets its Let's Encrypt certificate
  through the proxy on first request.
- `app` and the apex are created by `wrangler deploy` (custom domains in each
  `wrangler.jsonc`).
- Optional second layer: a WAF rate-limiting rule on `/v1/auth/*`.

## 5. First deploy

```bash
npm run deploy:api
```

Then:

```bash
curl https://api.tinypush.app/healthz        # {"ok":true,...}
```

Run `npm run deploy:web` and `npm run deploy:landing`, sign up at
`https://console.tinypush.app/signup`, then make yourself super admin:

```bash
cd /opt/tinypush/current/apps/api
set -a; . /opt/tinypush/.env; set +a
node dist/scripts/promote-admin.js you@example.com
```

## Day-to-day

```bash
systemctl status tinypush-api tinypush-worker
journalctl -u tinypush-api -f            # live logs (also: dashboard → Admin → Logs)
journalctl -u tinypush-worker -f
sudo -u postgres psql tinypush
cat /opt/tinypush/current/REVISION       # deployed commit
```

**Rollback:**

```bash
/opt/tinypush/deploy.sh --rollback                 # previous release
/opt/tinypush/deploy.sh --rollback <release-dir>   # a specific one (ls /opt/tinypush/releases)
```

A rollback switches code only. Migrations only move forward, so keep them
backward compatible: add columns, and don't rename or drop in the same release
that stops using them.

**Restarts** take about 2 seconds. Browsers' SSE streams reconnect on their
own and catch up with `Last-Event-ID`, and the worker finishes in-flight jobs
before stopping.

**Changing server config:** `deploy:api` ships application code only. After
editing anything in `deploy/` (units, Caddyfile, scripts, `postgresql.conf`),
run `npm run deploy:server`. It is safe to re-run and won't overwrite `.env`
or the database.

**Log files** live in `/var/log/tinypush` (one series per day and process).
A file rolls over at `LOG_MAX_FILE_MB` (50). Files older than
`LOG_RETENTION_DAYS` (7) are deleted, and so are the oldest files once the
folder passes `LOG_MAX_TOTAL_MB` (500). Each process checks every 10 minutes,
so logs cannot fill the disk. `journalctl` keeps its own copy, capped by
journald's settings.

**Memory limits:** each service is capped by `MemoryMax=300M` and V8 by
`--max-old-space-size=192` in its unit. Raise both on bigger instances.

## Backups

```bash
sudo crontab -e
# 03:15 UTC nightly
15 3 * * * /opt/tinypush/backup.sh >> /opt/tinypush/backups/backup.log 2>&1
```

Set a lifecycle rule on the bucket (e.g. 30 days). **Test a restore** once:

```bash
aws s3 cp s3://.../tinypush-<stamp>.dump /tmp/t.dump
sudo -u postgres pg_restore -d tinypush --clean --if-exists /tmp/t.dump
```

## Scaling later

1. Bigger instance: no changes needed; raise the memory caps.
2. Move Postgres to RDS: change `DATABASE_URL` and stop the local Postgres.
   Then several API hosts become possible. Ship stdout to a log service, since
   log files are per host, and use Cloudflare rate limiting, since the in-app
   limiter is per process.
