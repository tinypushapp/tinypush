import type { Snippet } from "./snippets";

export type UseCaseGroup = "monitoring" | "business" | "product";

export const USE_CASE_GROUPS: Record<
	UseCaseGroup,
	{ title: string; blurb: string }
> = {
	monitoring: {
		title: "Monitoring & DevOps alerts",
		blurb:
			"Point your scripts, crons, workers and CI at one HTTP endpoint and get a push the moment something breaks or finishes.",
	},
	business: {
		title: "Business events & webhooks",
		blurb:
			"Turn webhooks and app events into instant alerts: new sales, signups, leads and anything your agents or scrapers find.",
	},
	product: {
		title: "In-app notifications for your users",
		blurb:
			"Give your own users a live notification bell, inbox and web push without building the real-time stack.",
	},
};

export interface Faq {
	q: string;
	a: string;
}

export interface UseCase {
	slug: string;
	group: UseCaseGroup;
	/** Card + H1 title. */
	title: string;
	/** <title>, ~60 chars, leads with the primary keyword. */
	metaTitle: string;
	/** Meta description, ~155 chars. */
	metaDescription: string;
	/** Search phrases this page targets; shown as "Also searched as". */
	keywords: string[];
	/** Sample notification drawn in the page graphic (scripts/use-case-images.mjs). */
	toast: { title: string; body: string };
	summary: string;
	problem: string;
	/** What tinypush does vs what your code does. */
	approach: string;
	steps: string[];
	code: Snippet;
	ideas: string[];
	faqs: Faq[];
	related: string[];
}

const API = "https://api.tinypush.app/v1/notifications";

export const USE_CASES: UseCase[] = [
	// Monitoring & DevOps
	{
		slug: "uptime-monitoring-alerts",
		group: "monitoring",
		title: "Website down alerts and uptime monitoring",
		metaTitle: "Website Down Alerts: Push Notifications for Uptime Checks",
		metaDescription:
			"Get an instant browser push when your website or API goes down. Build a tiny uptime checker with one cron and the tinypush API. No per-seat pricing.",
		keywords: [
			"website down alert",
			"uptime monitoring push notification",
			"api down notification",
			"site down notifier",
			"self-hosted uptime alerts",
		],
		toast: {
			title: "DOWN: api.example.com",
			body: "HTTP 503 · 2 regions failing",
		},
		summary:
			"Check your sites and APIs every minute and get a push notification the second one stops answering, and again when it's back.",
		problem:
			"Hosted uptime tools charge per monitor and per alert channel, and email alerts arrive late or land in spam. You want a fast, cheap ping when production is down.",
		approach:
			"Your checker (a cron, a GitHub Action, a Cloudflare Worker) does the HTTP check. tinypush delivers the alert live to your open tabs and as web push to your laptop or phone, and keeps a history of every incident.",
		steps: [
			'Create a project and API key in the tinypush dashboard. Use your own user id (e.g. "ops") as the recipient.',
			"Run a check every minute: request the URL, treat non-2xx or a timeout as down.",
			"Only alert on state changes (up → down, down → up) so you don't get a push every minute. Store the last state in a file, KV or Redis.",
			'Send category "uptime" with the URL and status code in metadata; use an Idempotency-Key per incident so retries don\'t double-alert.',
			"Open the page where you show your tinypush inbox once and allow notifications; alerts now reach you even with the tab closed.",
		],
		code: {
			label: "bash · cron every minute",
			code: `#!/usr/bin/env bash
URL="https://example.com/healthz"
code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$URL")
if [ "$code" != "200" ]; then
  curl -s -X POST ${API} \\
    -H "X-API-Key: $TINYPUSH_API_KEY" \\
    -H "Content-Type: application/json" \\
    -H "Idempotency-Key: down-$(date +%Y%m%d%H)" \\
    -d "{\\"userIds\\":[\\"ops\\"],\\"webPush\\":true,\\"category\\":\\"uptime\\",
        \\"payload\\":{\\"title\\":\\"DOWN: $URL\\",\\"body\\":\\"HTTP $code\\"},
        \\"metadata\\":{\\"url\\":\\"$URL\\",\\"status\\":\\"$code\\"}}"
fi`,
		},
		ideas: [
			"Check from two regions and alert only when both fail, to avoid false alarms.",
			"Alert on slow responses (e.g. over 2 s) as a separate warning category.",
			"Notify the whole on-call team by passing several user ids.",
		],
		faqs: [
			{
				q: "Does tinypush ping my website for me?",
				a: "No. tinypush is the alert channel. The check itself is a few lines in a cron, GitHub Action or serverless function, which keeps it free and fully under your control.",
			},
			{
				q: "Will I get alerts on my phone?",
				a: "Yes, through web push. Allow notifications on the page where you show your tinypush inbox; on iOS, add that page to the home screen first.",
			},
			{
				q: "How do I avoid an alert every minute while a site is down?",
				a: "Track the last state and only send on changes, or use an Idempotency-Key that stays the same for the whole incident.",
			},
		],
		related: [
			"cron-job-monitoring",
			"ssl-certificate-expiry-alerts",
			"server-resource-alerts",
		],
	},
	{
		slug: "cron-job-monitoring",
		group: "monitoring",
		title: "Cron job failure notifications",
		metaTitle: "Cron Job Failure Notifications: Get a Push When Cron Fails",
		metaDescription:
			"Get notified when a cron job fails, runs too long or stops running. Wrap any crontab entry with one curl call to tinypush and get instant web push alerts.",
		keywords: [
			"cron job failure notification",
			"cron job monitoring",
			"alert when cron job fails",
			"crontab notify on error",
			"dead man's switch cron",
			"scheduled task monitoring",
		],
		toast: {
			title: "Cron failed: nightly-report",
			body: "exit 1 · psql: connection refused",
		},
		summary:
			"Wrap any crontab line so you get a push when it exits with an error, plus a simple heartbeat pattern to catch jobs that silently stop running.",
		problem:
			"Cron fails silently. MAILTO goes nowhere, nightly jobs break for weeks before anyone notices, and dedicated cron monitors are another subscription.",
		approach:
			"A tiny shell wrapper runs your command and calls tinypush when it fails, with the exit code and the last lines of output. For missed runs, a second check compares the job's last-success timestamp with its schedule.",
		steps: [
			"Save the wrapper below as /usr/local/bin/notify-on-fail and make it executable.",
			"Prefix crontab entries: `0 3 * * * notify-on-fail nightly-report /opt/jobs/report.sh`.",
			'On failure it sends category "cron" with the job name, exit code and output tail.',
			"For a dead man's switch, have the job touch a timestamp file on success, and a separate hourly cron alert if that file is older than expected.",
		],
		code: {
			label: "bash · notify-on-fail wrapper",
			code: `#!/usr/bin/env bash
name="$1"; shift
out=$("$@" 2>&1); status=$?
if [ $status -ne 0 ]; then
  tail=$(echo "$out" | tail -n 5 | jq -Rs .)
  curl -s -X POST ${API} \\
    -H "X-API-Key: $TINYPUSH_API_KEY" \\
    -H "Content-Type: application/json" \\
    -d "{\\"userIds\\":[\\"ops\\"],\\"webPush\\":true,\\"category\\":\\"cron\\",
        \\"payload\\":{\\"title\\":\\"Cron failed: $name\\",\\"body\\":$tail},
        \\"metadata\\":{\\"job\\":\\"$name\\",\\"exit\\":$status}}"
fi
exit $status`,
		},
		ideas: [
			"Send a success notification for weekly jobs so you know they ran.",
			"Alert when a job runs longer than usual by timing it in the wrapper.",
			"Use the same wrapper for systemd timers and Kubernetes CronJobs.",
		],
		faqs: [
			{
				q: "Can tinypush detect a cron job that never ran?",
				a: "tinypush delivers alerts; it doesn't watch schedules. Use the heartbeat pattern: the job records its last success, and a second check sends an alert when that gets too old.",
			},
			{
				q: "Does it work with Kubernetes CronJobs or GitHub Actions schedules?",
				a: "Yes. Anything that can make an HTTP request can send an alert, so the same curl works in a container, a workflow step or a serverless function.",
			},
		],
		related: [
			"background-job-failure-alerts",
			"backup-job-alerts",
			"script-finished-notifications",
		],
	},
	{
		slug: "background-job-failure-alerts",
		group: "monitoring",
		title: "Background job completion and failure alerts",
		metaTitle: "Background Job Failure Alerts for BullMQ, Sidekiq & Celery",
		metaDescription:
			"Get real-time push notifications when background jobs fail or finish. Hook tinypush into BullMQ, Sidekiq, Celery or any queue worker in a few lines.",
		keywords: [
			"background job failure alert",
			"bullmq failed job notification",
			"sidekiq job failure alert",
			"celery task failure notification",
			"queue worker monitoring",
			"job completion notification",
		],
		toast: {
			title: "Job failed: send-invoices",
			body: "3/3 attempts · SMTP timeout",
		},
		summary:
			"Hook your queue's failed and completed events so the team gets a push when jobs exhaust their retries, and users get one when their job is done.",
		problem:
			"Failed jobs pile up in a dead-letter queue nobody looks at, and users refresh the page waiting for an export that finished minutes ago.",
		approach:
			"Your worker already emits failed and completed events. Forward them to tinypush: failures to your ops user ids, completions to the user who started the job.",
		steps: [
			"Listen for the queue's final-failure event (after retries) rather than every attempt.",
			'Send category "job-failed" to your ops ids with the job name, id and error message.',
			'On completion, send category "job-done" to the user who queued it, with a link to the result.',
			"Use the job id as the Idempotency-Key so a worker restart never double-notifies.",
		],
		code: {
			label: "TypeScript · BullMQ worker",
			code: `worker.on("failed", async (job, err) => {
  if (job.attemptsMade < job.opts.attempts) return;
  await fetch("${API}", {
    method: "POST",
    headers: {
      "X-API-Key": process.env.TINYPUSH_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": \`failed-\${job.id}\`,
    },
    body: JSON.stringify({
      userIds: ["ops"],
      webPush: true,
      category: "job-failed",
      payload: { title: \`Job failed: \${job.name}\`, body: err.message },
      metadata: { jobId: job.id, queue: job.queueName },
    }),
  });
});`,
		},
		ideas: [
			"Alert when the queue backlog passes a threshold.",
			"Notify users when an import, video render or report is ready.",
			"Group failures by queue using metadata for quick filtering.",
		],
		faqs: [
			{
				q: "Which job queues does this work with?",
				a: "Any of them: BullMQ, Sidekiq, Celery, RQ, graphile-worker, Laravel queues, AWS SQS consumers. If your worker can make an HTTP request, it can send an alert.",
			},
			{
				q: "Will I get spammed by retries?",
				a: "Only alert on the final failure, and pass the job id as the Idempotency-Key so repeated sends return the original notification.",
			},
		],
		related: [
			"error-exception-alerts",
			"cron-job-monitoring",
			"webhook-notifications",
		],
	},
	{
		slug: "error-exception-alerts",
		group: "monitoring",
		title: "Real-time error and exception alerts",
		metaTitle: "Real-Time Error Alerts: Push Notifications for Exceptions",
		metaDescription:
			"Get an instant push notification when your app throws an unhandled exception or a 500. A lightweight error alerting layer for Node, Python and any backend.",
		keywords: [
			"real-time error alerts",
			"exception notification",
			"500 error alert",
			"production error notification",
			"lightweight error monitoring",
			"node unhandled exception alert",
		],
		toast: {
			title: "500 on POST /checkout",
			body: "TypeError: cart.items is undefined",
		},
		summary:
			"Send a push from your error handler when production throws, so you hear about a broken checkout before your users email you.",
		problem:
			"Full error trackers are great but heavy for side projects and small teams, and their alerts are often batched or buried in email.",
		approach:
			"Add one call in your global error handler. tinypush delivers it live and keeps a history; pair it with your logs for the full stack trace.",
		steps: [
			"Call tinypush from your framework's error middleware or process-level handlers (unhandledRejection, uncaughtException).",
			'Send category "error" with the route, error message and a request id in metadata.',
			"Rate-limit in-process (e.g. one alert per error message per 5 minutes) so a crash loop doesn't flood you.",
			"Link to your log search with the request id in the payload url.",
		],
		code: {
			label: "TypeScript · Express error handler",
			code: `app.use(async (err, req, res, next) => {
  res.status(500).json({ error: "Internal error" });
  await fetch("${API}", {
    method: "POST",
    headers: {
      "X-API-Key": process.env.TINYPUSH_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      userIds: ["ops"],
      webPush: true,
      category: "error",
      payload: { title: \`500 on \${req.method} \${req.path}\`, body: err.message },
      metadata: { requestId: req.id, route: req.path },
    }),
  }).catch(() => {});
});`,
		},
		ideas: [
			"Alert on frontend errors by posting from your backend's error-report endpoint.",
			"Alert when the error rate passes a threshold instead of on every error.",
			"Forward Sentry or log-based alerts through a webhook to tinypush.",
		],
		faqs: [
			{
				q: "Is tinypush a Sentry replacement?",
				a: "No. tinypush doesn't capture stack traces or group errors. It's a fast, cheap alert channel; use it on its own for small apps or alongside your error tracker.",
			},
			{
				q: "Can a crash loop flood my notifications?",
				a: "Add a small in-memory rate limit or reuse an Idempotency-Key per error and time window.",
			},
		],
		related: [
			"background-job-failure-alerts",
			"uptime-monitoring-alerts",
			"deploy-notifications",
		],
	},
	{
		slug: "deploy-notifications",
		group: "monitoring",
		title: "CI/CD and deploy notifications",
		metaTitle: "GitHub Actions Push Notifications for Builds & Deploys",
		metaDescription:
			"Get a browser push when a GitHub Actions, GitLab CI or Vercel deploy succeeds or fails. One curl step sends build and deploy notifications to your team.",
		keywords: [
			"github actions push notification",
			"deploy notification",
			"ci build failed alert",
			"gitlab ci notification",
			"deployment status alert",
		],
		toast: {
			title: "Build failed on main",
			body: "api-server #1842 · 3 tests failed",
		},
		summary:
			"Add one step to your pipeline and the team gets a push when a build breaks or a deploy goes live.",
		problem:
			"CI emails are noisy and chat channels scroll away. You want a clear, immediate signal for the events that matter: main is red, prod deploy is done.",
		approach:
			"A final workflow step calls tinypush with the status, commit and run link. Send failures to everyone on the project, successes only to the author.",
		steps: [
			"Store TINYPUSH_API_KEY as a repository secret.",
			"Add a step with `if: failure()` (and optionally `if: success()`) at the end of the job.",
			'Send category "deploy" or "build" with repo, branch and run id in metadata.',
			"Link the payload url to the run so one click opens the logs.",
		],
		code: {
			label: "YAML · GitHub Actions step",
			code: `- name: Notify on failure
  if: failure()
  run: |
    curl -s -X POST ${API} \\
      -H "X-API-Key: \${{ secrets.TINYPUSH_API_KEY }}" \\
      -H "Content-Type: application/json" \\
      -d '{"userIds":["ops"],"webPush":true,"category":"build",
           "payload":{"title":"Build failed on \${{ github.ref_name }}",
             "body":"\${{ github.repository }} #\${{ github.run_number }}"}}'`,
		},
		ideas: [
			"Notify when a release tag is published.",
			"Ping reviewers when a preview deploy is ready.",
			"Alert when a database migration step fails.",
		],
		faqs: [
			{
				q: "Does it work outside GitHub Actions?",
				a: "Yes: GitLab CI, CircleCI, Jenkins, Buildkite, Vercel and Netlify build hooks all run shell steps or send webhooks you can forward.",
			},
		],
		related: [
			"error-exception-alerts",
			"script-finished-notifications",
			"uptime-monitoring-alerts",
		],
	},
	{
		slug: "server-resource-alerts",
		group: "monitoring",
		title: "Server disk, CPU and memory alerts",
		metaTitle: "Disk Space & CPU Alerts: Server Monitoring Push Notifications",
		metaDescription:
			"Get a push notification when a server's disk fills up or CPU and memory stay high. A shell script plus tinypush gives you simple server alerts in minutes.",
		keywords: [
			"disk space alert",
			"server monitoring notification",
			"high cpu alert",
			"low memory notification",
			"linux server alert script",
			"homelab alerts",
		],
		toast: {
			title: "db-1: disk 91% full",
			body: "/var/lib/postgresql · 4.2 GB left",
		},
		summary:
			"A five-line script on a timer warns you before a disk fills up or a box runs out of memory, on VPSes, homelab machines and Raspberry Pis.",
		problem:
			"A full disk takes down databases and logs without warning. A full monitoring stack is overkill for a handful of servers.",
		approach:
			"A cron script reads `df`, load and memory, and calls tinypush when a threshold is crossed. Same curl, any machine.",
		steps: [
			"Pick thresholds (e.g. disk over 85%, memory over 90%).",
			"Run the script every 5 minutes from cron or a systemd timer.",
			"Include the hostname in the title and metadata so alerts from many machines are easy to tell apart.",
			"Use an Idempotency-Key per host, metric and hour so you get one alert, not twelve.",
		],
		code: {
			label: "bash · disk check",
			code: `#!/usr/bin/env bash
used=$(df / --output=pcent | tail -1 | tr -dc '0-9')
if [ "$used" -gt 85 ]; then
  curl -s -X POST ${API} \\
    -H "X-API-Key: $TINYPUSH_API_KEY" \\
    -H "Content-Type: application/json" \\
    -H "Idempotency-Key: disk-$(hostname)-$(date +%Y%m%d%H)" \\
    -d "{\\"userIds\\":[\\"ops\\"],\\"webPush\\":true,\\"category\\":\\"server\\",
        \\"payload\\":{\\"title\\":\\"$(hostname): disk $used% full\\"},
        \\"metadata\\":{\\"host\\":\\"$(hostname)\\",\\"disk\\":$used}}"
fi`,
		},
		ideas: [
			"Alert when a systemd service enters the failed state.",
			"Notify when a Docker container restarts repeatedly.",
			"Watch temperature on homelab hardware and Raspberry Pis.",
		],
		faqs: [
			{
				q: "Do I need to install an agent?",
				a: "No. curl is enough. tinypush has no agent; your script decides what to check and when to alert.",
			},
		],
		related: [
			"uptime-monitoring-alerts",
			"backup-job-alerts",
			"security-login-alerts",
		],
	},
	{
		slug: "backup-job-alerts",
		group: "monitoring",
		title: "Backup success and failure notifications",
		metaTitle: "Backup Failed Notifications: Alerts for Database Backups",
		metaDescription:
			"Know the moment a database or server backup fails. Send push notifications from pg_dump, restic, borg or rclone backup scripts with one curl call.",
		keywords: [
			"backup failed notification",
			"database backup alert",
			"restic backup notification",
			"borg backup alert",
			"pg_dump backup monitoring",
		],
		toast: {
			title: "Backup FAILED on db-1",
			body: "pg_dump: permission denied",
		},
		summary:
			"Get a push when a nightly backup fails, and a quiet weekly confirmation that they're still running.",
		problem:
			"Backups fail silently until the day you need to restore. Most teams find out too late.",
		approach:
			"Your backup script reports success or failure to tinypush with size and duration. The inbox becomes a log of every backup run.",
		steps: [
			"Run the backup, capture the exit code, size and duration.",
			'On failure, send category "backup" to your ops ids with the error.',
			"On success, send a notification only once a week so you know it's alive without the noise.",
			"Alert if the backup is suspiciously small compared to the last one.",
		],
		code: {
			label: "bash · pg_dump backup",
			code: `#!/usr/bin/env bash
file="/backups/db-$(date +%F).sql.gz"
if ! pg_dump "$DATABASE_URL" | gzip > "$file"; then
  title="Backup FAILED on $(hostname)"
else
  title="Backup OK: $(du -h "$file" | cut -f1)"
fi
curl -s -X POST ${API} \\
  -H "X-API-Key: $TINYPUSH_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d "{\\"userIds\\":[\\"ops\\"],\\"webPush\\":true,\\"category\\":\\"backup\\",
      \\"payload\\":{\\"title\\":\\"$title\\"}}"`,
		},
		ideas: [
			"Alert when an off-site sync (rclone, S3) fails.",
			"Run a monthly restore test and report the result.",
		],
		faqs: [
			{
				q: "Can I use this with restic or borgmatic?",
				a: "Yes. Both can run hook commands on success and failure; point them at a curl call to tinypush.",
			},
		],
		related: [
			"cron-job-monitoring",
			"server-resource-alerts",
			"script-finished-notifications",
		],
	},
	{
		slug: "ssl-certificate-expiry-alerts",
		group: "monitoring",
		title: "SSL certificate and domain expiry alerts",
		metaTitle: "SSL Certificate Expiry Alerts via Push Notification",
		metaDescription:
			"Get warned before an SSL certificate or domain expires. A daily check script plus tinypush sends push notifications 14, 7 and 1 day ahead.",
		keywords: [
			"ssl certificate expiry alert",
			"ssl expiration notification",
			"certbot renewal failed alert",
			"domain expiry reminder",
		],
		toast: {
			title: "SSL for shop.example.com",
			body: "Expires in 7 days · renewal failed",
		},
		summary:
			"A daily check warns you days before a certificate or domain expires, and right away if certbot renewal fails.",
		problem:
			"Auto-renewal breaks quietly (DNS change, firewall, rate limits) and you find out when browsers show a scary warning.",
		approach:
			"A daily cron reads each certificate's expiry with openssl and sends a tinypush alert at set thresholds.",
		steps: [
			"List your domains in the script.",
			"Read the expiry date with `openssl s_client` and compute days left.",
			"Alert at 14, 7 and 1 days using an Idempotency-Key per domain and threshold.",
			"Also hook certbot's renewal failure into the same alert.",
		],
		code: {
			label: "bash · daily SSL check",
			code: `#!/usr/bin/env bash
for d in example.com api.example.com; do
  end=$(echo | openssl s_client -servername $d -connect $d:443 2>/dev/null \\
    | openssl x509 -noout -enddate | cut -d= -f2)
  days=$(( ($(date -d "$end" +%s) - $(date +%s)) / 86400 ))
  if [ $days -le 14 ]; then
    curl -s -X POST ${API} \\
      -H "X-API-Key: $TINYPUSH_API_KEY" \\
      -H "Content-Type: application/json" \\
      -H "Idempotency-Key: ssl-$d-$days" \\
      -d "{\\"userIds\\":[\\"ops\\"],\\"webPush\\":true,\\"category\\":\\"ssl\\",
          \\"payload\\":{\\"title\\":\\"SSL for $d expires in $days days\\"}}"
  fi
done`,
		},
		ideas: [
			"Check domain registration expiry with whois.",
			"Alert on API keys or tokens nearing expiry.",
		],
		faqs: [
			{
				q: "Doesn't my certificate authority email me already?",
				a: "Some don't anymore (Let's Encrypt stopped expiry emails in 2025), and emails get missed. A daily check of your own is more reliable.",
			},
		],
		related: [
			"uptime-monitoring-alerts",
			"cron-job-monitoring",
			"server-resource-alerts",
		],
	},
	{
		slug: "script-finished-notifications",
		group: "monitoring",
		title: "Notify me when a script or training run finishes",
		metaTitle: "Get Notified When a Script Finishes: Push Alerts for Long Jobs",
		metaDescription:
			"Get a push notification when a long-running script, data pipeline or ML training run finishes or crashes. Works from bash, Python and Jupyter.",
		keywords: [
			"notify when script finishes",
			"python script finished notification",
			"ml training complete notification",
			"long running command alert",
			"jupyter notebook notify when done",
		],
		toast: { title: "Training finished", body: "acc=0.942 · 3h 12m on gpu-2" },
		summary:
			"Start a long job, walk away, and get a push on your laptop or phone when it finishes or crashes.",
		problem:
			"Model training, data migrations and scrapers run for hours. You keep checking the terminal, or you miss the moment it crashed.",
		approach:
			"Append one call to your command, or wrap your Python main in try/except. tinypush delivers the result wherever you are.",
		steps: [
			"Add a shell function `notify` that posts a title to tinypush.",
			'Chain it: `python train.py && notify "Training done" || notify "Training crashed"`.',
			"In Python, send final metrics (loss, accuracy, duration) in the body.",
			"Use metadata for run ids so you can find a run later in the inbox.",
		],
		code: {
			label: "Python · notify at the end of a run",
			code: `import os, requests, time

def notify(title, body=""):
    requests.post("${API}",
        headers={"X-API-Key": os.environ["TINYPUSH_API_KEY"]},
        json={"userIds": ["me"], "webPush": True, "category": "run",
              "payload": {"title": title, "body": body}})

start = time.time()
try:
    acc = train()
    notify("Training finished", f"acc={acc:.3f} in {time.time()-start:.0f}s")
except Exception as e:
    notify("Training crashed", str(e))
    raise`,
		},
		ideas: [
			"Get a push at each epoch milestone.",
			"Notify when a big file download or upload completes.",
			"Alert when a scraper finishes with a summary of results.",
		],
		faqs: [
			{
				q: "Does it work from a remote GPU server or Colab?",
				a: "Yes. The script only makes an outbound HTTPS request, so it works from any machine with internet access.",
			},
		],
		related: [
			"background-job-failure-alerts",
			"cron-job-monitoring",
			"ai-agent-notifications",
		],
	},
	{
		slug: "security-login-alerts",
		group: "monitoring",
		title: "SSH login and admin access alerts",
		metaTitle: "SSH Login Alerts: Push Notification on Every Server Login",
		metaDescription:
			"Get a push notification whenever someone logs in over SSH or into your admin panel. Simple PAM hook and API examples with tinypush.",
		keywords: [
			"ssh login notification",
			"ssh login alert",
			"admin login alert",
			"suspicious login notification",
			"server access alert",
		],
		toast: { title: "SSH login: root@web-2", body: "from 203.0.113.7 · 02:14" },
		summary:
			"Know immediately when someone logs into a server or your admin panel, with user, IP and time.",
		problem:
			"Unexpected access is the earliest sign of a breach, but auth logs are rarely read in real time.",
		approach:
			"A PAM hook on the server (or a line in your admin login handler) sends a tinypush alert on each successful login.",
		steps: [
			"Create /etc/ssh/notify-login.sh that posts $PAM_USER and $PAM_RHOST to tinypush.",
			"Add `session optional pam_exec.so /etc/ssh/notify-login.sh` to /etc/pam.d/sshd.",
			"For your app, send from the admin login handler with IP and user agent.",
			'Use category "security" so these stand out from routine alerts.',
		],
		code: {
			label: "bash · PAM login hook",
			code: `#!/usr/bin/env bash
[ "$PAM_TYPE" = "open_session" ] || exit 0
curl -s -X POST ${API} \\
  -H "X-API-Key: $TINYPUSH_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d "{\\"userIds\\":[\\"ops\\"],\\"webPush\\":true,\\"category\\":\\"security\\",
      \\"payload\\":{\\"title\\":\\"SSH login: $PAM_USER@$(hostname)\\",
                   \\"body\\":\\"from $PAM_RHOST\\"}}" &`,
		},
		ideas: [
			"Alert on sudo use or new SSH keys.",
			"Alert users themselves when their account signs in from a new device.",
		],
		faqs: [
			{
				q: "Will this slow down SSH logins?",
				a: "Run the curl in the background (as shown with &) so the login never waits on the network.",
			},
		],
		related: [
			"server-resource-alerts",
			"error-exception-alerts",
			"new-signup-alerts",
		],
	},

	// Business events & webhooks
	{
		slug: "webhook-notifications",
		group: "business",
		title: "Webhook to push notification",
		metaTitle: "Webhook to Push Notification: Get Alerted on Any Webhook",
		metaDescription:
			"Turn any webhook into an instant push notification. Forward Stripe, GitHub, Shopify or Zapier webhooks to tinypush and get alerted when they arrive or fail.",
		keywords: [
			"webhook to push notification",
			"notify when webhook received",
			"webhook alert",
			"webhook failure notification",
			"zapier push notification",
		],
		toast: {
			title: "shopify: orders/create",
			body: "#1043 · $86.00 · 2 items",
		},
		summary:
			"A tiny relay endpoint turns any webhook (Stripe, GitHub, Shopify, Zapier, n8n) into a push notification, and alerts you when your own webhook handlers fail.",
		problem:
			"Webhooks fire constantly, and the important ones (disputes, failed payments, failed deliveries) go unnoticed in logs.",
		approach:
			"Your webhook handler verifies the signature as usual, then calls tinypush for the events you care about. If processing throws, it sends a failure alert instead.",
		steps: [
			"Add a call to tinypush inside your existing webhook handler, after signature verification.",
			'Map event types to categories and titles (e.g. charge.dispute.created → "Dispute opened").',
			"Wrap processing in try/catch and alert on failure with the event id.",
			"Use the webhook's event id as the Idempotency-Key, since providers retry deliveries.",
		],
		code: {
			label: "TypeScript · webhook relay",
			code: `app.post("/webhooks/:source", express.json(), async (req, res) => {
  const event = req.body; // verify the provider's signature first
  res.sendStatus(200);
  await fetch("${API}", {
    method: "POST",
    headers: {
      "X-API-Key": process.env.TINYPUSH_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": \`\${req.params.source}-\${event.id}\`,
    },
    body: JSON.stringify({
      userIds: ["ops"],
      webPush: true,
      category: \`webhook:\${req.params.source}\`,
      payload: { title: \`\${req.params.source}: \${event.type}\` },
      metadata: { eventId: event.id },
    }),
  });
});`,
		},
		ideas: [
			"Forward n8n, Make or Zapier steps to tinypush with an HTTP action.",
			"Alert when a webhook you send to customers keeps failing.",
			"Notify on GitHub stars, issues or sponsorships.",
		],
		faqs: [
			{
				q: "Do I need a server to receive webhooks?",
				a: "You need somewhere to run a few lines of code: your existing backend, a serverless function or a Cloudflare Worker. tinypush handles delivery after that.",
			},
			{
				q: "What about duplicate webhook deliveries?",
				a: "Use the provider's event id as the Idempotency-Key. A duplicate returns the original notification instead of sending again.",
			},
		],
		related: [
			"stripe-payment-alerts",
			"background-job-failure-alerts",
			"form-submission-alerts",
		],
	},
	{
		slug: "stripe-payment-alerts",
		group: "business",
		title: "Stripe payment and new sale notifications",
		metaTitle: "Stripe Payment Notifications: Push Alert for Every New Sale",
		metaDescription:
			"Get a push notification for every new Stripe sale, failed payment, dispute or cancellation. Relay Stripe webhooks to tinypush in minutes.",
		keywords: [
			"stripe payment notification",
			"new sale notification",
			"stripe webhook push notification",
			"failed payment alert",
			"stripe dispute alert",
			"subscription cancelled notification",
		],
		toast: { title: "New sale: $49.00", body: "Pro plan · maya@acme.co" },
		summary:
			'Hear the "cha-ching" for every new sale, and catch failed payments, disputes and cancellations right away.',
		problem:
			"Default payment emails are slow and generic. Founders want a live feed of revenue events, and a fast alert for the ones that need action.",
		approach:
			"Your Stripe webhook handler forwards selected events to tinypush with amount and customer, using the Stripe event id for idempotency.",
		steps: [
			"Listen for checkout.session.completed, invoice.payment_failed, charge.dispute.created and customer.subscription.deleted.",
			"Verify the Stripe signature, then send a notification with amount and customer email.",
			"Use separate categories (sale, payment-failed, dispute, churn) so you can filter.",
			"Link to the Stripe dashboard object in the payload url.",
		],
		code: {
			label: "TypeScript · Stripe webhook",
			code: `const event = stripe.webhooks.constructEvent(raw, sig, secret);
if (event.type === "checkout.session.completed") {
  const s = event.data.object;
  await fetch("${API}", {
    method: "POST",
    headers: {
      "X-API-Key": process.env.TINYPUSH_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": event.id,
    },
    body: JSON.stringify({
      userIds: ["founder"],
      webPush: true,
      category: "sale",
      payload: {
        title: \`New sale: $\${(s.amount_total / 100).toFixed(2)}\`,
        body: s.customer_details?.email,
      },
    }),
  });
}`,
		},
		ideas: [
			"Daily revenue summary from a cron.",
			"Alert on trials that are about to end.",
			"Same pattern for Paddle, Lemon Squeezy or Gumroad webhooks.",
		],
		faqs: [
			{
				q: "Is this a LogSnag alternative?",
				a: "For event notifications, yes: send any product or revenue event to tinypush and see it live with web push. tinypush doesn't build charts from events.",
			},
		],
		related: [
			"new-signup-alerts",
			"webhook-notifications",
			"form-submission-alerts",
		],
	},
	{
		slug: "new-signup-alerts",
		group: "business",
		title: "New user signup and product event alerts",
		metaTitle: "New Signup Notifications: Real-Time Alerts for Product Events",
		metaDescription:
			"Get a push for every new signup, upgrade or key product event. A simple real-time event feed for founders and indie hackers, from one API call.",
		keywords: [
			"new signup notification",
			"new user alert",
			"product event notifications",
			"indie hacker notifications",
			"real-time user activity alerts",
		],
		toast: { title: "New signup", body: "sam@studio.dev via Product Hunt" },
		summary:
			"A live feed of the moments that matter: new signups, upgrades, first project created, team invites.",
		problem:
			"Early-stage founders want to feel every signup and react fast (a welcome email, a follow-up), without opening an analytics tool all day.",
		approach:
			"Call tinypush from your signup and upgrade handlers. The inbox becomes your live event feed, and web push makes every signup a small celebration.",
		steps: [
			"Send from the signup handler after the user is created.",
			"Add events for activation moments (first project, first API call) and upgrades.",
			"Put plan, source and referrer in metadata.",
			"Filter out low-value categories later in the page where you show the inbox.",
		],
		code: {
			label: "TypeScript · after signup",
			code: `await fetch("${API}", {
  method: "POST",
  headers: {
    "X-API-Key": process.env.TINYPUSH_API_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    userIds: ["founder"],
    webPush: true,
    category: "signup",
    payload: { title: "New signup", body: \`\${user.email} via \${source}\` },
    metadata: { userId: user.id, plan: user.plan, source },
  }),
});`,
		},
		ideas: [
			"Alert sales when a high-value account signs up.",
			"Notify when a user hits a usage limit.",
			"Ping support when a customer leaves feedback.",
		],
		faqs: [
			{
				q: "Can I send these to my whole team?",
				a: "Yes, pass every team member's id in userIds (up to 1,000 per request).",
			},
		],
		related: [
			"stripe-payment-alerts",
			"form-submission-alerts",
			"in-app-notification-center",
		],
	},
	{
		slug: "form-submission-alerts",
		group: "business",
		title: "Contact form and lead notifications",
		metaTitle: "Form Submission Notifications: Instant Alerts for New Leads",
		metaDescription:
			"Get a push notification the moment someone submits a contact form, demo request or waitlist signup. Respond to leads in minutes, not hours.",
		keywords: [
			"form submission notification",
			"new lead alert",
			"contact form push notification",
			"demo request notification",
			"waitlist signup alert",
		],
		toast: { title: "New demo request", body: "Lena, Northwind · 50 seats" },
		summary:
			"Answer leads while they're still on your site: a push for every contact form, demo request or waitlist signup.",
		problem:
			"Lead response time drives conversion, but form emails get buried in the inbox.",
		approach:
			"Your form handler (or a serverless function behind a static site) sends the lead to tinypush with name, company and message.",
		steps: [
			"Call tinypush from your form endpoint after validating input.",
			"Use categories lead, demo and waitlist.",
			"Route demo requests to the sales team's user ids.",
			"Link to your CRM record in the payload url.",
		],
		code: {
			label: "TypeScript · serverless form handler",
			code: `export async function POST(req: Request) {
  const { name, email, message } = await req.json();
  await fetch("${API}", {
    method: "POST",
    headers: {
      "X-API-Key": process.env.TINYPUSH_API_KEY!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      userIds: ["sales"],
      webPush: true,
      category: "lead",
      payload: { title: \`New lead: \${name}\`, body: message.slice(0, 140) },
      metadata: { email },
    }),
  });
  return Response.json({ ok: true });
}`,
		},
		ideas: [
			"Alert on new reviews or support tickets.",
			"Notify when someone books a call.",
		],
		faqs: [
			{
				q: "Does it work with static sites (Astro, Next.js, Hugo)?",
				a: "Yes. Post the form to a serverless function and call tinypush from there. Never expose your API key in the browser.",
			},
		],
		related: [
			"new-signup-alerts",
			"webhook-notifications",
			"stripe-payment-alerts",
		],
	},
	{
		slug: "ai-agent-notifications",
		group: "business",
		title: "AI agent completion and human-in-the-loop approvals",
		metaTitle:
			"AI Agent Notifications: Alerts When Agents Finish or Need Input",
		metaDescription:
			"Notify users when an AI agent finishes a task, fails or needs human approval. Real-time push notifications for LLM agents and long-running AI workflows.",
		keywords: [
			"ai agent notifications",
			"human in the loop approval notification",
			"llm task completion alert",
			"notify when ai agent done",
			"agent workflow alerts",
		],
		toast: {
			title: "Your agent needs approval",
			body: "Send 42 outreach emails?",
		},
		summary:
			"Agents run for minutes or hours. Tell users the moment an agent finishes, fails, or is waiting for their approval.",
		problem:
			"Users won't sit watching an agent work. Without a nudge they never come back to approve the next step, and the run stalls.",
		approach:
			"Call tinypush from your agent's tool or step hooks. Approval requests become notifications with a deep link; the user approves in your app and the agent resumes.",
		steps: [
			'On run completion, send category "agent-done" with a summary and a link to the result.',
			'When the agent needs approval, send category "agent-approval" with the action it wants to take.',
			"Mark the notification read or archived once the user approves, so the inbox doubles as a to-do list.",
			"Use the run id in metadata and the Idempotency-Key.",
		],
		code: {
			label: "TypeScript · approval request tool",
			code: `async function requestApproval(run, action) {
  await fetch("${API}", {
    method: "POST",
    headers: {
      "X-API-Key": process.env.TINYPUSH_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": \`approve-\${run.id}-\${action.id}\`,
    },
    body: JSON.stringify({
      userIds: [run.userId],
      webPush: true,
      category: "agent-approval",
      payload: {
        title: "Your agent needs approval",
        body: action.description,
        url: \`/runs/\${run.id}/approve/\${action.id}\`,
      },
      metadata: { runId: run.id },
    }),
  });
}`,
		},
		ideas: [
			"Notify when a deep-research report is ready.",
			"Alert your team when an agent hits a spending or token limit.",
			"Stream step-by-step progress into the user's inbox.",
		],
		faqs: [
			{
				q: "Can the notification approve the action directly?",
				a: "Notifications link back to your app, where the user approves with their normal session. That keeps approvals authenticated and auditable.",
			},
		],
		related: [
			"script-finished-notifications",
			"background-job-failure-alerts",
			"approval-workflow-notifications",
		],
	},
	{
		slug: "price-stock-alerts",
		group: "business",
		title: "Price drop, stock and scraper alerts",
		metaTitle: "Price Drop & Back-in-Stock Alerts with Push Notifications",
		metaDescription:
			"Build price drop, back-in-stock and change-detection alerts. Your scraper checks the page; tinypush pushes the alert to you or your users instantly.",
		keywords: [
			"price drop alert",
			"back in stock notification",
			"website change detection alert",
			"scraper push notification",
			"price tracker notifications",
		],
		toast: {
			title: "Back in stock: Trail Runner 3",
			body: "Size 42 · $119 (was $149)",
		},
		summary:
			"Watch prices, stock, job boards or any web page, and push the change to yourself or thousands of subscribers.",
		problem:
			"Changes are only valuable if you hear about them first. Email digests arrive after the deal is gone.",
		approach:
			"Your scraper or poller detects the change; tinypush fans it out to every watcher in one request and delivers it to the live inbox and as web push.",
		steps: [
			"Poll the source on a schedule and compare with the last value.",
			"On change, look up everyone watching that item.",
			"Send one request with all watcher ids (batches of 1,000).",
			"Use item id + new value as the Idempotency-Key.",
		],
		code: {
			label: "Python · price watcher",
			code: `price = fetch_price(item_url)
if price < last_price:
    requests.post("${API}",
        headers={"X-API-Key": os.environ["TINYPUSH_API_KEY"],
                 "Idempotency-Key": f"{item_id}-{price}"},
        json={"userIds": watchers(item_id), "webPush": True,
              "category": "price-drop",
              "payload": {"title": f"Price drop: {name}",
                          "body": f"Now {price} (was {last_price})",
                          "url": item_url},
              "metadata": {"itemId": item_id}})`,
		},
		ideas: [
			"Alert on new job postings matching keywords.",
			"Notify when appointment or ticket slots open up.",
			"Track competitor pricing changes.",
		],
		faqs: [
			{
				q: "Can I notify thousands of users about one change?",
				a: "Yes. Send up to 1,000 user ids per request and loop over batches; each user gets their own notification.",
			},
		],
		related: [
			"webhook-notifications",
			"order-status-notifications",
			"new-signup-alerts",
		],
	},

	// In-app notifications
	{
		slug: "in-app-notification-center",
		group: "product",
		title: "In-app notification center for SaaS",
		metaTitle: "In-App Notification Center API for SaaS: Bell, Inbox & Push",
		metaDescription:
			"Add a real-time notification bell and inbox to your SaaS app: mentions, comments, assignments. Unread counts, live updates and web push from one API.",
		keywords: [
			"in-app notification center",
			"notification inbox api",
			"notification bell react",
			"saas notifications",
			"real-time notifications api",
		],
		toast: {
			title: "Priya mentioned you",
			body: "@sam can you review the roadmap?",
		},
		summary:
			"Mentions, comments and assignments delivered live to a bell and inbox in your app, with unread counts and history.",
		problem:
			"Building notifications in-house means a real-time server, a reconnect strategy, read state, counts and push. That's weeks of work for something users expect on day one.",
		approach:
			"Your backend sends events; your frontend gets an end-user token and reads the inbox, live stream and counts. tinypush handles real-time delivery, catch-up on reconnect and read state.",
		steps: [
			"Send from your backend when a comment, mention or assignment is saved.",
			"Issue end-user tokens from your backend (POST /v1/end-user-tokens).",
			"In the frontend, render the unread count and subscribe to the live stream.",
			"Mark seen when the bell opens and read when an item is clicked.",
		],
		code: {
			label: "TypeScript · send a mention",
			code: `await fetch("${API}", {
  method: "POST",
  headers: {
    "X-API-Key": process.env.TINYPUSH_API_KEY,
    "Content-Type": "application/json",
    "Idempotency-Key": \`comment-\${comment.id}\`,
  },
  body: JSON.stringify({
    userIds: mentionedUserIds,
    webPush: true,
    category: "mention",
    payload: {
      title: \`\${author.name} mentioned you\`,
      body: comment.text.slice(0, 140),
      url: \`/tasks/\${task.id}#c\${comment.id}\`,
    },
    metadata: { taskId: task.id },
  }),
});`,
		},
		ideas: [
			"Social apps: likes, follows, replies.",
			"Education: new lessons, grades, deadlines.",
			"Marketplaces: messages, offers, bids.",
		],
		faqs: [
			{
				q: "Do I need websockets?",
				a: "No. tinypush streams to the browser over Server-Sent Events and catches up on anything missed after a reconnect.",
			},
		],
		related: [
			"order-status-notifications",
			"approval-workflow-notifications",
			"new-signup-alerts",
		],
	},
	{
		slug: "order-status-notifications",
		group: "product",
		title: "Order and delivery status notifications",
		metaTitle: "Order Status Notifications: Real-Time Shipping Updates",
		metaDescription:
			"Send real-time order confirmed, shipped and delivered notifications in your store, plus web push when the tab is closed. Idempotent and webhook-safe.",
		keywords: [
			"order status notification",
			"shipping update push notification",
			"ecommerce web push",
			"delivery notification api",
		],
		toast: {
			title: "Your order has shipped",
			body: "#A-2291 arrives Thursday",
		},
		summary:
			"Keep shoppers informed from paid to delivered, in your store and as web push.",
		problem:
			"Shoppers close the tab after checkout, and an email for every step is noise.",
		approach:
			"Your order-status webhook or job sends each transition to tinypush, keyed by order and status so replays never double-send.",
		steps: [
			"Ask for web push permission after the first order.",
			'Send on each state change with category "order" and orderId in metadata.',
			"Use order id + status as the Idempotency-Key.",
			"Archive older notifications when the order is delivered.",
		],
		code: {
			label: "TypeScript · on status change",
			code: `await fetch("${API}", {
  method: "POST",
  headers: {
    "X-API-Key": process.env.TINYPUSH_API_KEY,
    "Content-Type": "application/json",
    "Idempotency-Key": \`order-\${order.id}-\${order.status}\`,
  },
  body: JSON.stringify({
    userIds: [order.customerId],
    webPush: true,
    category: "order",
    payload: { title: \`Order \${order.status}\`, url: \`/orders/\${order.id}\` },
    metadata: { orderId: order.id },
  }),
});`,
		},
		ideas: [
			"Food delivery and ride status.",
			"Dispatch updates for drivers and technicians.",
		],
		faqs: [
			{
				q: "Will shoppers get notifications with the store closed?",
				a: "Yes, if they allowed web push. Otherwise notifications wait in their inbox until they return.",
			},
		],
		related: [
			"in-app-notification-center",
			"price-stock-alerts",
			"stripe-payment-alerts",
		],
	},
	{
		slug: "approval-workflow-notifications",
		group: "product",
		title: "Approval workflow notifications",
		metaTitle: "Approval Workflow Notifications for Internal Tools",
		metaDescription:
			"Notify approvers about expense, access and time-off requests in real time, and tell requesters the outcome. Unread counts double as an approval queue.",
		keywords: [
			"approval workflow notification",
			"internal tool notifications",
			"expense approval alert",
			"access request notification",
		],
		toast: { title: "Expense needs approval", body: "Sam · $240 team dinner" },
		summary:
			"Requests reach approvers instantly; outcomes reach requesters. The unread count is the approval queue.",
		problem:
			"Approvals stall when approvers don't notice requests, and email threads lose context.",
		approach:
			"Send a notification to approvers on request, and to the requester on decision; archive the approver's notification when it's handled.",
		steps: [
			'Notify approvers with category "approval" and requestId in metadata.',
			"Notify the requester when approved or rejected.",
			"Archive the approver's notification after the decision.",
		],
		code: {
			label: "TypeScript · new request",
			code: `await fetch("${API}", {
  method: "POST",
  headers: {
    "X-API-Key": process.env.TINYPUSH_API_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    userIds: approverIds,
    webPush: true,
    category: "approval",
    payload: { title: "Expense needs approval", url: \`/expenses/\${id}\` },
    metadata: { requestId: id },
  }),
});`,
		},
		ideas: [
			"Content review queues.",
			"Access and permission requests.",
			"Agent action approvals.",
		],
		faqs: [
			{
				q: "Can I clear notifications for a request once it's handled?",
				a: "Yes. Notifications can be archived from the inbox, and you can mark all notifications in a category at once.",
			},
		],
		related: [
			"ai-agent-notifications",
			"in-app-notification-center",
			"new-signup-alerts",
		],
	},
];

export const getUseCase = (slug: string) =>
	USE_CASES.find((u) => u.slug === slug);
