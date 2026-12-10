import { Link } from "react-router";

export function WorkerNoticeBanner() {
	return (
		<div className="tp-worker-alert" role="status">
			<div className="tp-worker-alert-copy">
				<strong>Worker is not running</strong>
				<span>
					Notifications are saved in Postgres, but live SSE delivery is paused
					until the background worker starts.
				</span>
			</div>
			<Link to="/system" className="tp-btn tp-btn-secondary tp-btn-sm">
				See System →
			</Link>
		</div>
	);
}
