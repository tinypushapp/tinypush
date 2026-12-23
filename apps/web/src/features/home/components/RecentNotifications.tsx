import { Link } from "react-router";
import {
	EmptyState,
	ErrorBanner,
	Skeleton,
	TimeDisplay,
} from "../../../components/shared/index.ts";
import {
	NotificationStatus,
	notificationTitle,
	useNotificationsList,
} from "../../notifications/index.ts";

interface RecentNotificationsProps {
	project: { id: string; name: string };
}

export function RecentNotifications({ project }: RecentNotificationsProps) {
	const list = useNotificationsList(project.id, { limit: 6 });
	const rows = list.data?.pages[0]?.data ?? [];

	return (
		<section className="tp-card is-flush">
			<div className="tp-card-head">
				<h2 className="tp-card-title">Latest in {project.name}</h2>
				<Link
					to={`/projects/${project.id}/notifications`}
					className="tp-card-link"
				>
					View all
				</Link>
			</div>
			<ErrorBanner error={list.error} onRetry={() => void list.refetch()} />
			<ul className="tp-recent" aria-busy={list.isLoading}>
				{list.isLoading &&
					[62, 48, 70, 54, 66, 44].map((w) => (
						<li key={w}>
							<div>
								<Skeleton width={`${w}%`} height={13} />
								<Skeleton width="30%" height={11} />
							</div>
						</li>
					))}
				{rows.map((n) => (
					<li key={n.id}>
						<div>
							<strong>
								{notificationTitle(n) || (
									<span className="muted">No title</span>
								)}
							</strong>
							<span>
								<code className="tp-mono">{n.userId}</code> ·{" "}
								<TimeDisplay value={n.createdAt} relative />
							</span>
						</div>
						<NotificationStatus item={n} />
					</li>
				))}
			</ul>
			{list.isSuccess && rows.length === 0 && (
				<EmptyState title="No notifications yet" />
			)}
		</section>
	);
}
