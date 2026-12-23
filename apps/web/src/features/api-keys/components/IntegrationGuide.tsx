import { useState } from "react";
import { CopyIcon } from "../../../components/shared/CopyCode.tsx";
import {
	API_BASE_URL,
	API_REFERENCE_URL,
	INTEGRATION_DOCS_URL,
} from "../../../lib/config.ts";

type GuideTab = "send" | "node" | "token" | "sse";

interface IntegrationGuideProps {
	activeKey?: string | null;
}

export function IntegrationGuide({ activeKey }: IntegrationGuideProps) {
	const [tab, setTab] = useState<GuideTab>("send");
	const [copied, setCopied] = useState(false);

	const keyPlaceholder = activeKey || "tp_your_api_key";

	const snippets: Record<GuideTab, { title: string; code: string }> = {
		send: {
			title: "Send a notification from your backend",
			code: `curl -X POST ${API_BASE_URL}/v1/notifications \\
  -H "X-API-Key: ${keyPlaceholder}" \\
  -H "Idempotency-Key: order_123_shipped" \\
  -H "Content-Type: application/json" \\
  -d '{
    "userIds": ["user_1"],
    "category": "order",
    "payload": {
      "title": "Order shipped",
      "body": "Package #123 is on the way."
    }
  }'`,
		},
		node: {
			title: "Send a notification from Node.js",
			code: `await fetch("${API_BASE_URL}/v1/notifications", {
  method: "POST",
  headers: {
    "X-API-Key": process.env.TINYPUSH_API_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    userIds: ["user_1"],
    category: "comment",
    payload: { title: "New reply", body: "Ada replied to your thread." },
  }),
});`,
		},
		token: {
			title: "Give a signed-in user a short-lived token, from your backend",
			code: `curl -X POST ${API_BASE_URL}/v1/end-user-tokens \\
  -H "X-API-Key: ${keyPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{ "userId": "user_1" }'

# Returns: { "token": "eyJ...", "expiresAt": "..." }`,
		},
		sse: {
			title: "Stream live events and mark them read, in the browser",
			code: `const stream = new EventSource(
  "${API_BASE_URL}/v1/inbox/stream?token=" + endUserToken
);

stream.addEventListener("notification", (event) => {
  const notification = JSON.parse(event.data);
  console.log("Live notification:", notification.payload);
});

// Mark a notification read:
await fetch("${API_BASE_URL}/v1/inbox/notifications/" + id, {
  method: "PATCH",
  headers: {
    Authorization: "Bearer " + endUserToken,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ read: true }),
});`,
		},
	};

	const current = snippets[tab];

	async function handleCopyCode() {
		await navigator.clipboard.writeText(current.code);
		setCopied(true);
		setTimeout(() => setCopied(false), 1500);
	}

	return (
		<section className="tp-card">
			<div className="tp-card-head">
				<div>
					<h2 className="tp-card-title">Quickstart</h2>
					<p className="tp-card-desc">{current.title}</p>
				</div>
				<div className="tp-guide-links">
					<a
						href={INTEGRATION_DOCS_URL}
						target="_blank"
						rel="noopener noreferrer"
						className="tp-btn tp-btn-sm"
					>
						Integration docs
					</a>
					<a
						href={API_REFERENCE_URL}
						target="_blank"
						rel="noopener noreferrer"
						className="tp-btn tp-btn-sm"
					>
						API reference
					</a>
				</div>
			</div>

			<div className="tp-guide-bar">
				<div className="tp-segmented" role="tablist">
					{(
						[
							["send", "Send (cURL)"],
							["node", "Send (Node.js)"],
							["token", "User token"],
							["sse", "Live stream"],
						] as const
					).map(([id, label]) => (
						<button
							key={id}
							type="button"
							role="tab"
							aria-selected={tab === id}
							className={tab === id ? "is-active" : ""}
							onClick={() => setTab(id)}
						>
							{label}
						</button>
					))}
				</div>

				<button
					type="button"
					className="tp-btn tp-btn-sm is-icon"
					onClick={handleCopyCode}
					aria-label={copied ? "Copied" : "Copy snippet"}
					title={copied ? "Copied" : "Copy snippet"}
				>
					<CopyIcon copied={copied} />
				</button>
			</div>

			<div className="tp-code-block">
				<pre>{current.code}</pre>
			</div>
		</section>
	);
}
