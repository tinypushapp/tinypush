import type { Snippet } from "./snippets";

export interface Faq {
	q: string;
	a: string;
}

export interface UseCase {
	slug: string;
	/** Who reads the notification: your app's users, or you. Decides the last step. */
	audience: "users" | "you";
	/** Card + H1 title. */
	title: string;
	/** <title>, ~60 chars, leads with the primary keyword. */
	metaTitle: string;
	/** Meta description, ~155 chars. */
	metaDescription: string;
	summary: string;
	problem: string;
	/** The notification shown in the artwork and sent by the "try it" command. */
	example: { category: string; title: string; body: string };
	/** What the recipe does, in a sentence or two. Placed right above the code. */
	recipe: string;
	code: Snippet;
	/** Extra code the recipe needs, such as the crontab lines. */
	usage?: { text: string; code: Snippet };
	faqs: Faq[];
}

export const USE_CASES: UseCase[] = [
	{
		slug: "in-app-notification-center",
		audience: "users",
		title: "A notification center for your app",
		metaTitle: "In-App Notification Center API for SaaS: Bell, Inbox & Push",
		metaDescription:
			"Add a real-time notification bell and inbox to your SaaS app for mentions, comments and assignments. Unread counts, live updates and web push from one API.",
		summary:
			"Mentions, comments and assignments, live in a bell and inbox inside your product.",
		problem:
			"Your users expect a bell. Building one means a real-time server, reconnects, unread counts and read state. With tinypush, your backend makes one call and your page gets one element.",
		example: {
			category: "mention",
			title: "Priya mentioned you",
			body: "Can you review the roadmap?",
		},
		recipe:
			"Call this after a comment is saved. The ids are your own user ids, so there is nothing to sync.",
		code: {
			label: "Node.js · after saving a comment",
			code: `import { createTinyPush } from "@tinypush/node";

const tinypush = createTinyPush(); // reads TINYPUSH_API_KEY

export async function notifyMentions(comment, mentionedUserIds) {
  if (mentionedUserIds.length === 0) return;

  await tinypush.send(
    {
      userIds: mentionedUserIds.map(String),
      category: "mention",
      payload: {
        title: \`\${comment.authorName} mentioned you\`,
        body: comment.text.slice(0, 140),
        url: \`/tasks/\${comment.taskId}\`,
      },
    },
    { idempotencyKey: \`comment-\${comment.id}\` },
  );
}`,
		},
		faqs: [
			{
				q: "What happens if a user is offline?",
				a: "The notification waits in their inbox. When their browser reconnects, it also catches up on anything it missed.",
			},
			{
				q: "Can I use my own design?",
				a: "Yes. Theme the ready-made bell, or build your own UI with the React hooks or the JavaScript client.",
			},
		],
	},
	{
		slug: "order-status-notifications",
		audience: "users",
		title: "Order and delivery updates",
		metaTitle: "Order Status Notifications: Real-Time Shipping Updates",
		metaDescription:
			"Tell shoppers when an order is confirmed, shipped and delivered: live in your store, and as web push after they close the tab. Safe to retry.",
		summary:
			"Tell shoppers when their order is confirmed, shipped and delivered, even after they close the tab.",
		problem:
			"“Where is my order?” is a support ticket you can avoid. Send each status change once, and it shows up live in your store and as web push for shoppers who turned it on.",
		example: {
			category: "order",
			title: "Your order has shipped",
			body: "Order #A-2291 arrives Thursday",
		},
		recipe:
			"Call this whenever an order changes status. The idempotency key means a repeated webhook or job won't notify the shopper twice.",
		code: {
			label: "Node.js · on every status change",
			code: `import { createTinyPush } from "@tinypush/node";

const tinypush = createTinyPush(); // reads TINYPUSH_API_KEY

const TITLES = {
  paid: "Order confirmed",
  shipped: "Your order has shipped",
  delivered: "Your order was delivered",
};

export async function notifyOrderStatus(order) {
  const title = TITLES[order.status];
  if (!title) return; // not a status shoppers care about

  await tinypush.send(
    {
      userIds: [String(order.customerId)],
      category: "order",
      webPush: true,
      payload: {
        title,
        body: \`Order #\${order.id}\`,
        url: \`/orders/\${order.id}\`,
      },
    },
    { idempotencyKey: \`order-\${order.id}-\${order.status}\` },
  );
}`,
		},
		faqs: [
			{
				q: "Do shoppers get it with the store closed?",
				a: "Yes, if they allowed web push in your store. Everyone else sees it in their inbox next time they visit.",
			},
			{
				q: "What about guest checkouts?",
				a: "tinypush delivers to a user id that your backend vouches for, so a guest needs an id in your session. If they won't come back to your site, email is the better channel.",
			},
		],
	},
	{
		slug: "ai-agent-notifications",
		audience: "users",
		title: "AI agents that need approval or finish",
		metaTitle:
			"AI Agent Notifications: Alerts When Agents Finish or Need Input",
		metaDescription:
			"Bring users back when an AI agent finishes a task or needs human approval. Live in-app and web push notifications for LLM agents and long-running workflows.",
		summary:
			"Bring people back the moment an agent finishes, or stops to ask for permission.",
		problem:
			"Nobody watches an agent work for ten minutes. If it stops to ask a question and nobody notices, the run stalls. A notification links the user straight to the decision.",
		example: {
			category: "agent",
			title: "Your agent needs approval",
			body: "Send 42 outreach emails?",
		},
		recipe:
			"Call these from your agent's tool or step hooks. The link opens your app, where the user approves with their normal login.",
		code: {
			label: "Node.js · in your agent's hooks",
			code: `import { createTinyPush } from "@tinypush/node";

const tinypush = createTinyPush(); // reads TINYPUSH_API_KEY

const tellUser = (run, step, title, body) =>
  tinypush.send(
    {
      userIds: [String(run.userId)],
      category: "agent",
      webPush: true,
      payload: { title, body, url: \`/runs/\${run.id}\` },
    },
    { idempotencyKey: \`run-\${run.id}-\${step}\` },
  );

export const askApproval = (run, action) =>
  tellUser(
    run,
    \`approve-\${action.id}\`,
    "Your agent needs approval",
    action.description,
  );

export const runFinished = (run) =>
  tellUser(run, "finished", "Your agent finished", run.summary);`,
		},
		faqs: [
			{
				q: "Can the user approve from the notification itself?",
				a: "No. It opens your app, where you know who is signed in and can record the decision.",
			},
			{
				q: "Does it work for exports, imports and video renders?",
				a: "Yes. Any job that outlasts a user's attention works the same way: send when it finishes, and link to the result.",
			},
		],
	},
	{
		slug: "stripe-payment-alerts",
		audience: "you",
		title: "Stripe sales, failed payments and disputes",
		metaTitle: "Stripe Payment Notifications: Alerts for Sales & Disputes",
		metaDescription:
			"Get an alert for every new Stripe sale, failed payment and dispute. One webhook endpoint turns Stripe events into live notifications for you and your team.",
		summary:
			"Know about every sale as it happens, and about failed payments and disputes while you can still act.",
		problem:
			"Disputes have a deadline and failed payments become lost customers, but both are easy to miss in email. One webhook endpoint puts the events that matter in front of your team.",
		example: {
			category: "stripe",
			title: "New sale: $49.00",
			body: "maya@example.com",
		},
		recipe:
			"In Stripe, add a webhook that sends the three events below to /webhooks/stripe on your server. If tinypush can't be reached, Stripe gets an error and tries again, and the event id prevents duplicates.",
		code: {
			label: "Node.js · Express 5",
			code: `import express from "express";
import Stripe from "stripe";
import { createTinyPush } from "@tinypush/node";

const app = express();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const tinypush = createTinyPush(); // reads TINYPUSH_API_KEY

const LABELS = {
  "checkout.session.completed": "New sale",
  "invoice.payment_failed": "Payment failed",
  "charge.dispute.created": "Dispute opened",
};

const money = (cents, currency) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency });

// Stripe signs the raw body, so don't put express.json() before this route.
const rawBody = express.raw({ type: "application/json" });

app.post("/webhooks/stripe", rawBody, async (req, res) => {
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return res.sendStatus(400); // not from Stripe
  }

  const label = LABELS[event.type];
  if (label) {
    const o = event.data.object;
    const amount = o.amount_total ?? o.amount_due ?? o.amount;
    const title = \`\${label}: \${money(amount, o.currency)}\`;
    const body = o.customer_details?.email ?? o.customer_email ?? o.reason ?? "";

    await tinypush.send(
      { userIds: ["ops"], category: "stripe", payload: { title, body } },
      { idempotencyKey: event.id },
    );
  }
  res.sendStatus(200);
});

app.listen(3000);`,
		},
		faqs: [
			{
				q: "Can my whole team get these?",
				a: "Yes. List everyone's id in userIds, up to 1,000 per request.",
			},
			{
				q: "Does it work for signups, leads or GitHub events?",
				a: "Yes. Send from your signup or form handler, or from another provider's webhook. Check that provider's signature first, and use its delivery id as the idempotency key.",
			},
			{
				q: "What about currencies without cents, like yen?",
				a: "Stripe sends those as whole amounts, so skip the division by 100 for them.",
			},
		],
	},
	{
		slug: "cron-job-monitoring",
		audience: "you",
		title: "Failed cron jobs and backups",
		metaTitle: "Cron Job Failure Notifications: Alerts for Crons & Backups",
		metaDescription:
			"Get notified when a cron job or database backup fails, with the exit code and error. Wrap any crontab line with a small script, and catch jobs that never ran.",
		summary:
			"Find out the same night when a cron job or backup fails, with the exit code and the error.",
		problem:
			"Cron fails silently. Most people find out their backups stopped on the day they need one. Wrap the crontab line once, and a failure reaches you with the last lines of output.",
		example: {
			category: "cron",
			title: "Cron failed: db-backup",
			body: "exit 1 · pg_dump: connection refused",
		},
		recipe:
			"Save this as /usr/local/bin/notify-on-fail and make it executable. It runs your command, passes on its output and exit code, and alerts you if it failed.",
		code: {
			label: "bash · /usr/local/bin/notify-on-fail",
			code: `#!/usr/bin/env bash
# Usage: notify-on-fail <name> <command...>
name="$1"; shift
out=$("$@" 2>&1); status=$?
[ -z "$out" ] || printf '%s\\n' "$out"

if [ "$status" -ne 0 ]; then
  /usr/local/bin/tinypush "Cron failed: $name" \\
    "exit $status · $(printf '%s' "$out" | tail -n 5 | tail -c 500)" cron
fi
exit "$status"`,
		},
		usage: {
			text: "Then put it in front of your jobs. The last line catches a backup that never ran at all: it alerts you if no new file appeared in 25 hours.",
			code: {
				label: "crontab -e",
				code: `0 3 * * *  /usr/local/bin/notify-on-fail nightly-report /opt/jobs/report.sh
30 3 * * * /usr/local/bin/notify-on-fail db-backup /opt/jobs/backup.sh
0 9 * * *  find /backups -name '*.gz' -mmin -1500 | grep -q . || /usr/local/bin/tinypush "No new backup in 25 hours" "" cron`,
			},
		},
		faqs: [
			{
				q: "My backup pipes pg_dump into gzip. Will a failure be caught?",
				a: "Only if the script starts with set -o pipefail. Without it, bash reports gzip's success and hides pg_dump's error.",
			},
			{
				q: "Does tinypush watch my schedule?",
				a: "No. It delivers the alert, and your server decides when to send one. If the whole server is down, it can't report that itself, so run that check from another machine.",
			},
		],
	},
];
