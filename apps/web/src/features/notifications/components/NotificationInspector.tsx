import type { ListProjectNotificationsResponse } from "@tinypush/sdk";
import { CopyCode, TimeDisplay } from "../../../components/shared/index.ts";

type NotificationItem = ListProjectNotificationsResponse["data"][number];

interface NotificationInspectorProps {
	item: NotificationItem;
}

export function NotificationInspector({ item }: NotificationInspectorProps) {
	return (
		<div className="tp-inspector">
			<div
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 12,
					flexWrap: "wrap",
				}}
			>
				<span className="tp-label">Notification ID</span>
				<CopyCode value={item.id} />
			</div>

			<div className="tp-lifecycle">
				<div className="tp-lifecycle-step">
					<span>Created</span>
					<TimeDisplay value={item.createdAt} />
				</div>
				<div className="tp-lifecycle-step">
					<span>Viewed</span>
					<TimeDisplay value={item.seenAt} />
				</div>
				<div className="tp-lifecycle-step">
					<span>Read</span>
					<TimeDisplay value={item.readAt} />
				</div>
				<div className="tp-lifecycle-step">
					<span>Archived</span>
					<TimeDisplay value={item.archivedAt} />
				</div>
			</div>

			<div className="tp-json-grid">
				<div className="tp-json-box">
					<span className="tp-json-box-label">Payload</span>
					<pre>{JSON.stringify(item.payload, null, 2)}</pre>
				</div>
				<div className="tp-json-box">
					<span className="tp-json-box-label">Metadata</span>
					<pre>{JSON.stringify(item.metadata, null, 2)}</pre>
				</div>
			</div>
		</div>
	);
}
