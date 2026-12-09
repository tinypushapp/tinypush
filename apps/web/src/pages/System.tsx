import { SystemCard } from "../ui/SystemCard.tsx";
import { useSystemHealth } from "../useSystemHealth.ts";

export function System() {
	const health = useSystemHealth();
	return (
		<>
			<h1>System</h1>
			<SystemCard health={health.data} error={health.error} />
			<p className="muted small">
				Every notification goes through the job queue and a worker before it
				reaches open inboxes, so live delivery stops when no worker is running.
				This is shared by every organization on this server.
			</p>
		</>
	);
}
