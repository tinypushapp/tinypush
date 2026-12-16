import { type FormEvent, useState } from "react";
import { CloseIcon, ErrorBanner } from "../../../components/shared/index.ts";
import { Select } from "../../../components/ui/index.ts";
import { useProjectPresence } from "../../stats/index.ts";
import { StatusDot } from "../../system/index.ts";
import { useSendNotification } from "../hooks/useNotifications.ts";

export interface SendWebPushSummary {
	requested: boolean;
	subscriptions: number;
}

export function formatSendFlash(
	sent: number,
	webPush?: SendWebPushSummary,
): string {
	const base = `Sent ${sent} notification${sent === 1 ? "" : "s"}.`;
	if (!webPush?.requested) return base;
	if (webPush.subscriptions === 0) {
		return `${base} Web push: 0 subscribed browsers, skipped.`;
	}
	return `${base} Web push: queued for ${webPush.subscriptions} subscribed browser${webPush.subscriptions === 1 ? "" : "s"}.`;
}

interface SendNotificationPanelProps {
	projectId: string;
	userIds?: string[];
	onDone: (
		sent: number,
		recipients?: string[],
		webPush?: SendWebPushSummary,
	) => void;
}

const PRESETS = [
	{
		label: "Comment",
		category: "comment",
		payload: {
			title: "Ada replied to your post",
			body: "Looks good — shipping this to prod now.",
			url: "/posts/42",
		},
		metadata: { postId: "p_42" },
	},
	{
		label: "Deploy",
		category: "deploy",
		payload: {
			title: "Deployment succeeded",
			body: "api-prod v2.4.1 is live on us-east-1.",
		},
		metadata: { env: "production", version: "2.4.1" },
	},
	{
		label: "Billing alert",
		category: "billing",
		payload: {
			title: "Usage reached 80%",
			body: "Your workspace has used 80,000 of 100,000 monthly events.",
		},
		metadata: { threshold: 0.8 },
	},
] as const;

export function SendNotificationPanel({
	projectId,
	userIds = [],
	onDone,
}: SendNotificationPanelProps) {
	const send = useSendNotification(projectId);
	const presence = useProjectPresence(projectId);
	const [userIdsText, setUserIdsText] = useState(userIds.join(", "));
	const [selectedPreset, setSelectedPreset] = useState<string>(
		PRESETS[0].label,
	);
	const [category, setCategory] = useState("comment");
	const [isWebPush, setIsWebPush] = useState(false);
	const [payloadText, setPayloadText] = useState(
		JSON.stringify(PRESETS[0].payload, null, 2),
	);
	const [metadataText, setMetadataText] = useState(
		JSON.stringify(PRESETS[0].metadata, null, 2),
	);
	const [jsonError, setJsonError] = useState<string | null>(null);

	function applyPreset(preset: (typeof PRESETS)[number]) {
		setCategory(preset.category);
		setPayloadText(JSON.stringify(preset.payload, null, 2));
		setMetadataText(JSON.stringify(preset.metadata, null, 2));
		setJsonError(null);
	}

	function addOnlineUser(id: string) {
		const existing = userIdsText
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean);
		if (existing.includes(id)) return;
		setUserIdsText([...existing, id].join(", "));
	}

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setJsonError(null);

		let payload: Record<string, unknown>;
		let metadata: Record<string, unknown> | undefined;
		try {
			const parsedPayload = JSON.parse(payloadText);
			if (
				!parsedPayload ||
				typeof parsedPayload !== "object" ||
				Array.isArray(parsedPayload)
			) {
				return setJsonError("Payload must be a JSON object.");
			}
			payload = parsedPayload as Record<string, unknown>;

			if (metadataText.trim()) {
				const parsedMeta = JSON.parse(metadataText);
				if (
					!parsedMeta ||
					typeof parsedMeta !== "object" ||
					Array.isArray(parsedMeta)
				) {
					return setJsonError("Metadata must be a JSON object.");
				}
				metadata = parsedMeta as Record<string, unknown>;
			}
		} catch {
			return setJsonError("Payload and metadata must be valid JSON objects.");
		}

		const recipients = userIdsText
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean);

		send.mutate(
			{
				userIds: recipients,
				payload,
				...(metadata && { metadata }),
				...(category.trim() && { category: category.trim() }),
				webPush: isWebPush,
			},
			{
				onSuccess: (res) => onDone(res.data.length, recipients, res.webPush),
			},
		);
	}

	const onlineUsers = presence.data?.data ?? [];

	return (
		<form className="tp-send-panel" onSubmit={handleSubmit}>
			<div className="tp-card-head" style={{ marginBottom: 0 }}>
				<div>
					<h3 className="tp-card-title">Send notification</h3>
					<p className="tp-card-desc">
						Stored in Postgres and pushed live over SSE to connected tabs.
					</p>
				</div>
				<div className="tp-send-presets">
					<Select
						prefix="Preset"
						ariaLabel="Select notification preset"
						options={PRESETS.map((p) => ({ value: p.label, label: p.label }))}
						value={selectedPreset}
						onChange={(label) => {
							setSelectedPreset(label);
							const preset = PRESETS.find((p) => p.label === label);
							if (preset) applyPreset(preset);
						}}
					/>
					<button
						type="button"
						className="tp-btn tp-btn-ghost tp-btn-sm"
						onClick={() => onDone(0)}
						aria-label="Close"
						title="Close"
					>
						<CloseIcon />
					</button>
				</div>
			</div>

			<div className="tp-send-grid">
				<div className="tp-field">
					<label htmlFor="tp-send-users" className="tp-label">
						User IDs (comma separated)
					</label>
					<input
						id="tp-send-users"
						name="userIds"
						className="tp-input"
						placeholder="user_1, user_2"
						value={userIdsText}
						onChange={(e) => setUserIdsText(e.target.value)}
						required
					/>
					{onlineUsers.length > 0 && (
						<div className="tp-online-chips">
							<span className="tp-label">Online:</span>
							{onlineUsers.slice(0, 6).map((u) => (
								<button
									key={u.userId}
									type="button"
									className="tp-online-chip"
									onClick={() => addOnlineUser(u.userId)}
									title={`Add ${u.userId}`}
								>
									<StatusDot status="ok" />
									<span>+ {u.userId}</span>
								</button>
							))}
						</div>
					)}
				</div>

				<label className="tp-field">
					<span className="tp-label">Category (optional)</span>
					<input
						name="category"
						className="tp-input"
						placeholder="comment"
						value={category}
						onChange={(e) => setCategory(e.target.value)}
					/>
				</label>
			</div>

			<div className="tp-send-grid">
				<label className="tp-field">
					<span className="tp-label">Payload (opaque JSON)</span>
					<textarea
						name="payload"
						className="tp-textarea"
						rows={6}
						value={payloadText}
						onChange={(e) => setPayloadText(e.target.value)}
						required
					/>
				</label>

				<label className="tp-field">
					<span className="tp-label">Metadata (JSON, optional)</span>
					<textarea
						name="metadata"
						className="tp-textarea"
						rows={6}
						value={metadataText}
						onChange={(e) => setMetadataText(e.target.value)}
						placeholder='{ "postId": "p_1" }'
					/>
				</label>
			</div>

			{jsonError && (
				<div className="tp-error-banner" role="alert">
					<span className="tp-error-banner-text">{jsonError}</span>
				</div>
			)}

			<ErrorBanner error={send.error} />

			<div className="tp-send-actions">
				<button
					type="submit"
					className="tp-btn tp-btn-accent"
					disabled={send.isPending}
				>
					{send.isPending ? "Sending..." : "Send notification"}
				</button>
				<label className="tp-send-check">
					<input
						type="checkbox"
						name="webPush"
						checked={isWebPush}
						onChange={(e) => setIsWebPush(e.target.checked)}
					/>
					Also send as web push to subscribed browsers
				</label>
			</div>
		</form>
	);
}
