import type { GetProjectPresenceResponse } from "@tinypush/sdk";
import { StatusDot } from "../../system/index.ts";

const formatConnectedSince = (iso: string) => {
	const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
	return m < 1
		? "just now"
		: m < 60
			? `${m}m`
			: `${Math.floor(m / 60)}h ${m % 60}m`;
};

interface OnlineNowCardProps {
	presence: GetProjectPresenceResponse | undefined;
	onSend: (userId: string) => void;
}

export function OnlineNowCard({ presence, onSend }: OnlineNowCardProps) {
	if (!presence) return null;

	return (
		<section className="tp-online-card">
			<div className="tp-online-head">
				<span className="tp-online-title">
					<StatusDot status={presence.users > 0 ? "ok" : "unknown"} />
					{presence.users === 0
						? "Nobody is online"
						: `${presence.users} user${presence.users === 1 ? "" : "s"} online`}
				</span>
				<span className="tp-online-meta">
					{presence.users === 0
						? "Users show up here while your app is open in a tab."
						: `${presence.connections} open connection${presence.connections === 1 ? "" : "s"}`}
				</span>
			</div>

			{presence.users > 0 && (
				<ul className="tp-online-list">
					{presence.data.map((u) => (
						<li key={u.userId} className="tp-online-row">
							<code className="tp-mono">{u.userId}</code>
							<div className="tp-online-row-meta">
								<span className="tp-online-meta">
									{u.connections > 1 ? `${u.connections} tabs · ` : ""}connected{" "}
									{formatConnectedSince(u.connectedAt)}
								</span>
								<button
									type="button"
									className="tp-btn tp-btn-sm"
									onClick={() => onSend(u.userId)}
								>
									Send
								</button>
							</div>
						</li>
					))}
				</ul>
			)}

			{presence.users > presence.data.length && (
				<p className="muted small" style={{ margin: 0 }}>
					Showing the first {presence.data.length} online users.
				</p>
			)}
		</section>
	);
}
