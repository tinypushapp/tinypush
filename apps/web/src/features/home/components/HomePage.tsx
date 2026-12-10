import { Link } from "react-router";
import { DOCS_URL } from "../../../lib/config.ts";
import { session } from "../../../session.ts";
import { useConsoleHome } from "../hooks/useConsoleHome.ts";
import { AccountSnapshot } from "./AccountSnapshot.tsx";
import { ExploreGrid } from "./ExploreGrid.tsx";
import { QuickstartBanner } from "./QuickstartBanner.tsx";
import "../home.css";

export function HomePage() {
	const { user, org, projects, health } = useConsoleHome();
	const projectList = projects.data?.data ?? [];
	const savedId = session.getProjectId();
	const defaultProject =
		(savedId && projectList.find((p) => p.id === savedId)) || projectList[0];

	return (
		<div className="tp-home-page">
			<header className="tp-home-header">
				<div>
					<span className="tp-home-eyebrow">Welcome back</span>
					<h1>{org.data?.name ? `${org.data.name} console` : "Console"}</h1>
				</div>

				<div className="tp-home-header-right">
					{defaultProject ? (
						<Link
							to={`/projects/${defaultProject.id}/api-keys`}
							className="tp-key-pill"
						>
							<span className="tp-key-dot" aria-hidden="true" />
							<span>API Keys · {defaultProject.name}</span>
						</Link>
					) : (
						<Link to="/projects" className="tp-key-pill">
							<span>Manage Projects</span>
						</Link>
					)}
				</div>
			</header>

			<QuickstartBanner defaultProjectId={defaultProject?.id} />

			<div className="tp-home-columns">
				<ExploreGrid defaultProjectId={defaultProject?.id} docsUrl={DOCS_URL} />
				<AccountSnapshot
					projectCount={projectList.length}
					health={health.data}
					healthError={health.error}
				/>
			</div>

			{user.isError && <p className="error">Unable to load account details.</p>}
		</div>
	);
}
