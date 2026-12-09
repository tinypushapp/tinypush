import type { ReactNode } from "react";
import { Link } from "react-router";

interface ExploreGridProps {
	defaultProjectId: string | undefined;
	docsUrl: string;
}

interface ExploreCard {
	title: string;
	description: string;
	to: string;
	featured: boolean;
	badge?: string;
	external: boolean;
	icon: ReactNode;
}

export function ExploreGrid({ defaultProjectId, docsUrl }: ExploreGridProps) {
	const projectBase = defaultProjectId
		? `/projects/${defaultProjectId}`
		: "/projects";

	const cards: ExploreCard[] = [
		{
			title: "Send Notification",
			description:
				"Trigger a test push from the UI or inspect your project's live delivery feed.",
			to: defaultProjectId ? `${projectBase}/notifications` : "/projects",
			featured: true,
			badge: "Live",
			external: false,
			icon: (
				<svg
					width="15"
					height="15"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.9"
					strokeLinecap="round"
					strokeLinejoin="round"
					aria-hidden="true"
				>
					<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
					<path d="M13.73 21a2 2 0 0 1-3.46 0" />
				</svg>
			),
		},
		{
			title: "API Keys",
			description:
				"Create and rotate server-side nk_ keys for sending notifications.",
			to: defaultProjectId ? `${projectBase}/api-keys` : "/projects",
			featured: false,
			external: false,
			icon: (
				<svg
					width="15"
					height="15"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.9"
					strokeLinecap="round"
					strokeLinejoin="round"
					aria-hidden="true"
				>
					<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
				</svg>
			),
		},
		{
			title: "Users & Presence",
			description:
				"See which end-users are currently connected to the live SSE stream.",
			to: defaultProjectId ? `${projectBase}/users` : "/projects",
			featured: false,
			external: false,
			icon: (
				<svg
					width="15"
					height="15"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.9"
					strokeLinecap="round"
					strokeLinejoin="round"
					aria-hidden="true"
				>
					<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
					<circle cx="9" cy="7" r="4" />
					<path d="M23 21v-2a4 4 0 0 0-3-3.87" />
					<path d="M16 3.13a4 4 0 0 1 0 7.75" />
				</svg>
			),
		},
		{
			title: "Project Overview",
			description:
				"Daily delivery stats, category breakdowns, and recent activity.",
			to: defaultProjectId ? `${projectBase}/overview` : "/projects",
			featured: false,
			external: false,
			icon: (
				<svg
					width="15"
					height="15"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.9"
					strokeLinecap="round"
					strokeLinejoin="round"
					aria-hidden="true"
				>
					<line x1="18" y1="20" x2="18" y2="10" />
					<line x1="12" y1="20" x2="12" y2="4" />
					<line x1="6" y1="20" x2="6" y2="14" />
				</svg>
			),
		},
		{
			title: "System Health",
			description:
				"Monitor API instances, database latency, background worker, and job queue.",
			to: "/system",
			featured: false,
			external: false,
			icon: (
				<svg
					width="15"
					height="15"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.9"
					strokeLinecap="round"
					strokeLinejoin="round"
					aria-hidden="true"
				>
					<polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
				</svg>
			),
		},
		{
			title: "OpenAPI Docs",
			description: "Interactive API reference and schema for every endpoint.",
			to: docsUrl,
			featured: false,
			external: true,
			icon: (
				<svg
					width="15"
					height="15"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.9"
					strokeLinecap="round"
					strokeLinejoin="round"
					aria-hidden="true"
				>
					<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
					<polyline points="14 2 14 8 20 8" />
					<line x1="16" y1="13" x2="8" y2="13" />
					<line x1="16" y1="17" x2="8" y2="17" />
				</svg>
			),
		},
	];

	return (
		<section className="tp-home-explore">
			<h2 className="tp-home-section-title">Explore console</h2>
			<div className="tp-explore-grid">
				{cards.map((card) =>
					card.external ? (
						<a
							key={card.title}
							href={card.to}
							target="_blank"
							rel="noopener noreferrer"
							className="tp-explore-card"
						>
							<div className="tp-explore-top">
								<span className="tp-explore-icon">{card.icon}</span>
							</div>
							<h3>{card.title}</h3>
							<p>{card.description}</p>
						</a>
					) : (
						<Link
							key={card.title}
							to={card.to}
							className={`tp-explore-card ${card.featured ? "is-featured" : ""}`}
						>
							<div className="tp-explore-top">
								<span className="tp-explore-icon">{card.icon}</span>
								{card.badge && (
									<span className="tp-explore-badge">{card.badge}</span>
								)}
							</div>
							<h3>{card.title}</h3>
							<p>{card.description}</p>
						</Link>
					),
				)}
			</div>
		</section>
	);
}
