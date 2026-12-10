import { useQueryClient } from "@tanstack/react-query";
import type { ListInboxResponse } from "@tinypush/sdk";
import { type FormEvent, useEffect, useState } from "react";
import {
	EmptyState,
	ErrorBanner,
	TimeDisplay,
} from "../../../components/shared/index.ts";
import { StatusDot } from "../../system/index.ts";
import { notificationsService } from "../services/notifications.service.ts";

type InboxItem = ListInboxResponse["data"][number];

interface LiveInboxTestbedProps {
	projectId: string;
	onClose: () => void;
}

export function LiveInboxTestbed({
	projectId,
	onClose,
}: LiveInboxTestbedProps) {
	const qc = useQueryClient();
	const [apiKey, setApiKey] = useState("");
	const [userId, setUserId] = useState("user_1");
	const [token, setToken] = useState<string | null>(null);
	const [streamState, setStreamState] = useState<
		"idle" | "connecting" | "live" | "reconnecting"
	>("idle");
	const [items, setItems] = useState<InboxItem[]>([]);
	const [counts, setCounts] = useState({ unread: 0, unseen: 0 });
	const [connecting, setConnecting] = useState(false);
	const [error, setError] = useState<unknown>(null);

	useEffect(() => {
		if (!token) {
			setStreamState("idle");
			return;
		}
		setStreamState("connecting");
		const baseUrl = import.meta.env.VITE_API_URL ?? "";
		const es = new EventSource(
			`${baseUrl}/v1/inbox/stream?token=${encodeURIComponent(token)}`,
		);

		es.onopen = () => setStreamState("live");
		es.addEventListener("counts", (e) => {
			setCounts(JSON.parse(e.data));
		});
		es.addEventListener("notification", (e) => {
			const incoming = JSON.parse(e.data) as InboxItem;
			setItems((prev) =>
				prev.some((x) => x.id === incoming.id) ? prev : [incoming, ...prev],
			);
			for (const key of ["notifications", "stats", "users"]) {
				qc.invalidateQueries({ queryKey: [key, projectId] });
			}
		});
		es.onerror = () => setStreamState("reconnecting");

		return () => {
			es.close();
		};
	}, [token, projectId, qc]);

	async function handleConnect(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setError(null);
		setConnecting(true);
		try {
			const res = await notificationsService.createEndUserToken(
				apiKey.trim(),
				userId.trim(),
			);
			const [inbox, c] = await Promise.all([
				notificationsService.listTestInbox(res.token),
				notificationsService.getTestInboxCounts(res.token),
			]);
			setItems(inbox.data);
			setCounts(c);
			setToken(res.token);
		} catch (err) {
			setError(err);
		} finally {
			setConnecting(false);
		}
	}

	async function handleUpdate(
		id: string,
		body: { seen?: boolean; read?: boolean; archived?: boolean },
	) {
		if (!token) return;
		try {
			const updated = await notificationsService.updateTestInboxItem(
				token,
				id,
				body,
			);
			setItems((prev) =>
				body.archived
					? prev.filter((item) => item.id !== id)
					: prev.map((item) => (item.id === id ? updated : item)),
			);
			const c = await notificationsService.getTestInboxCounts(token);
			setCounts(c);
			for (const key of ["notifications", "stats", "users"]) {
				qc.invalidateQueries({ queryKey: [key, projectId] });
			}
		} catch (err) {
			setError(err);
		}
	}

	const dotStatus =
		streamState === "live"
			? "ok"
			: streamState === "connecting" || streamState === "reconnecting"
				? "warn"
				: "unknown";

	return (
		<section className="tp-testbed">
			<div className="tp-card-head" style={{ marginBottom: 0 }}>
				<div>
					<h3 className="tp-card-title">Live end-user inbox simulator</h3>
					<p className="tp-card-desc">
						Simulate an end user subscribing to{" "}
						<code className="tp-mono">/v1/inbox/stream</code> and test live
						delivery + read states.
					</p>
				</div>
				<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
					{token && (
						<span className="tp-pill">
							<StatusDot status={dotStatus} />
							{streamState === "live" ? "Live SSE" : streamState}
						</span>
					)}
					<button
						type="button"
						className="tp-btn tp-btn-ghost tp-btn-sm"
						onClick={onClose}
					>
						Close
					</button>
				</div>
			</div>

			{!token ? (
				<form className="tp-testbed-connect" onSubmit={handleConnect}>
					<label className="tp-field">
						<span className="tp-label">Project API Key (tp_...)</span>
						<input
							className="tp-input"
							type="password"
							placeholder="Paste a tp_... key from API Keys"
							value={apiKey}
							onChange={(e) => setApiKey(e.target.value)}
							required
						/>
					</label>
					<label className="tp-field">
						<span className="tp-label">Simulate User ID</span>
						<input
							className="tp-input"
							placeholder="user_1"
							value={userId}
							onChange={(e) => setUserId(e.target.value)}
							required
						/>
					</label>
					<button
						type="submit"
						className="tp-btn tp-btn-accent"
						disabled={connecting}
					>
						{connecting ? "Connecting..." : "Connect SSE stream"}
					</button>
				</form>
			) : (
				<>
					<div className="tp-testbed-bar">
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: 8,
								flexWrap: "wrap",
							}}
						>
							<span className="tp-pill">
								User: <strong>{userId}</strong>
							</span>
							<span className="tp-pill is-accent">{counts.unread} unread</span>
							<span className="tp-pill">{counts.unseen} unseen</span>
						</div>
						<button
							type="button"
							className="tp-btn tp-btn-secondary tp-btn-sm"
							onClick={() => {
								setToken(null);
								setItems([]);
							}}
						>
							Disconnect
						</button>
					</div>

					{items.length === 0 ? (
						<EmptyState
							title="Inbox is empty"
							description={`Send a notification to "${userId}" using the composer above and watch it appear here live.`}
						/>
					) : (
						<div className="tp-testbed-list">
							{items.map((item) => {
								const p = item.payload as { title?: string; body?: string };
								return (
									<div
										key={item.id}
										className={`tp-testbed-item ${!item.readAt ? "is-unread" : ""}`}
									>
										<div className="tp-testbed-item-copy">
											<div className="tp-testbed-item-title">
												{!item.readAt && (
													<span className="tp-unread-dot" aria-hidden="true" />
												)}
												<strong>{p.title ?? "(no title)"}</strong>
												{item.category && (
													<span className="tp-pill">{item.category}</span>
												)}
											</div>
											{p.body && <p>{p.body}</p>}
											<TimeDisplay value={item.createdAt} />
										</div>

										<div className="tp-testbed-item-actions">
											{!item.seenAt && (
												<button
													type="button"
													className="tp-btn tp-btn-secondary tp-btn-sm"
													onClick={() => handleUpdate(item.id, { seen: true })}
												>
													Mark viewed
												</button>
											)}
											{!item.readAt && (
												<button
													type="button"
													className="tp-btn tp-btn-secondary tp-btn-sm"
													onClick={() => handleUpdate(item.id, { read: true })}
												>
													Mark read
												</button>
											)}
											<button
												type="button"
												className="tp-btn tp-btn-ghost tp-btn-sm"
												onClick={() =>
													handleUpdate(item.id, { archived: true })
												}
											>
												Archive
											</button>
										</div>
									</div>
								);
							})}
						</div>
					)}
				</>
			)}

			<ErrorBanner error={error} />
		</section>
	);
}
