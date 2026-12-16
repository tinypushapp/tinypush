import { Navigate } from "react-router";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { session } from "../../../session.ts";
import { useProjectsList } from "../../projects/hooks/useProjects.ts";

/**
 * Handles top-level `/testbed` navigation by forwarding to the active or first
 * project's live inbox testbed.
 */
export function TestbedRedirectPage() {
	const savedProjectId = session.getProjectId();
	const projects = useProjectsList();

	if (savedProjectId) {
		return <Navigate to={`/projects/${savedProjectId}/testbed`} replace />;
	}

	if (projects.isLoading) {
		return (
			<div className="tp-page">
				<div className="tp-card" aria-busy="true">
					<div className="tp-skel" style={{ height: 20, width: "40%" }} />
				</div>
			</div>
		);
	}

	if (projects.error) {
		return (
			<div className="tp-page">
				<ErrorBanner
					error={projects.error}
					onRetry={() => void projects.refetch()}
				/>
			</div>
		);
	}

	const firstId = projects.data?.data[0]?.id;
	if (firstId) {
		return <Navigate to={`/projects/${firstId}/testbed`} replace />;
	}

	return <Navigate to="/projects" replace />;
}
