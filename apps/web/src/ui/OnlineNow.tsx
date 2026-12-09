import type { GetProjectPresenceResponse } from "@tinypush/sdk";
import { Empty } from "../components.tsx";

const since = (iso: string) => {
	const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
	return m < 1
		? "just now"
		: m < 60
			? `${m}m`
			: `${Math.floor(m / 60)}h ${m % 60}m`;
};

/** Card listing users connected to the live stream right now. */
export function OnlineNow({
	presence,
	onSend,
}: {
	presence: GetProjectPresenceResponse | undefined;
	onSend: (userId: string) => void;
}) {
	if (!presence) return null;
	return (
		<section className="card stack">
			<div className="row between tight">
				<h3>
					<span className="live-dot" aria-hidden="true" /> Online now
				</h3>
				<span className="muted small">
					{presence.users} user{presence.users === 1 ? "" : "s"} ·{" "}
					{presence.connections} connection
					{presence.connections === 1 ? "" : "s"} · updates every 10s
				</span>
			</div>
			{presence.users === 0 ? (
				<Empty>Nobody is connected right now.</Empty>
			) : (
				<ul className="online-list">
					{presence.data.map((u) => (
						<li key={u.userId}>
							<code>{u.userId}</code>
							<span className="muted small">
								{u.connections > 1 ? `${u.connections} tabs · ` : ""}for{" "}
								{since(u.connectedAt)}
							</span>
							<button
								type="button"
								className="secondary small"
								onClick={() => onSend(u.userId)}
							>
								Send
							</button>
						</li>
					))}
				</ul>
			)}
			{presence.users > presence.data.length && (
				<p className="muted small">Showing the first {presence.data.length}.</p>
			)}
		</section>
	);
}
