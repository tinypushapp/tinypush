import { Link } from "react-router";
import {
	ErrorBanner,
	Icon,
	PageHeader,
	SkeletonCard,
	SkeletonTiles,
	StatTile,
} from "../../../components/shared/index.ts";
import { useActiveProject } from "../../projects/index.ts";
import { useConsoleHome } from "../hooks/useConsoleHome.ts";
import { ActivityCard } from "./ActivityCard.tsx";
import { ProjectsCard } from "./ProjectsCard.tsx";
import { RecentNotifications } from "./RecentNotifications.tsx";
import { SetupChecklist } from "./SetupChecklist.tsx";
import "../home.css";

export function HomePage() {
	const { user, org } = useConsoleHome();
	const { projects, list, activeProject } = useActiveProject();
	const usage = org.data?.usage;
	const sentToday = list.reduce((sum, p) => sum + p.sentLast24h, 0);
	const base = activeProject && `/projects/${activeProject.id}`;

	return (
		<div className="tp-page">
			<PageHeader
				title={org.data?.name ?? "Home"}
				subtitle="What’s happening across your projects."
				actions={
					base && (
						<>
							<Link to={`${base}/api-keys`} className="tp-btn">
								<Icon name="key" size={15} />
								API keys
							</Link>
							<Link
								to={`${base}/notifications?compose=1`}
								className="tp-btn tp-btn-accent"
							>
								<Icon name="send" size={15} />
								Send notification
							</Link>
						</>
					)
				}
			/>

			<ErrorBanner
				error={user.error ?? org.error}
				onRetry={() => {
					void user.refetch();
					void org.refetch();
				}}
			/>

			<SetupChecklist />

			{usage && projects.data ? (
				<div className="tp-stats-tiles">
					<StatTile
						label="Sent in 24 hours"
						value={sentToday}
						note={`Across ${list.length} project${list.length === 1 ? "" : "s"}`}
					/>
					<StatTile
						label="Sent this month"
						value={usage.notificationsThisMonth}
						limit={usage.monthlyNotificationLimit}
						note={
							usage.monthlyNotificationLimit === null ? "No limit" : undefined
						}
						to="/settings?tab=billing"
					/>
					<StatTile
						label="Live connections"
						value={usage.concurrentSse}
						limit={usage.concurrentSseLimit}
						note={
							usage.concurrentSseLimit === null ? "Open right now" : undefined
						}
					/>
					<StatTile
						label="Team members"
						value={usage.teamMembers}
						note={
							usage.teamMemberLimit === null
								? "No limit"
								: `${usage.teamMemberLimit} seat${usage.teamMemberLimit === 1 ? "" : "s"} on your plan`
						}
						to="/settings?tab=team"
					/>
				</div>
			) : (
				!org.error && <SkeletonTiles count={4} />
			)}

			<div className="tp-home-columns">
				<div className="tp-home-col">
					{activeProject ? (
						<ActivityCard project={activeProject} />
					) : (
						projects.isLoading && <SkeletonCard blockHeight={228} />
					)}
					<ProjectsCard />
				</div>
				{activeProject ? (
					<RecentNotifications project={activeProject} />
				) : (
					projects.isLoading && <SkeletonCard blockHeight={320} />
				)}
			</div>
		</div>
	);
}
