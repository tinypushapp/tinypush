import { useActiveProject } from "../../projects/index.ts";
import { useSystemHealth } from "../../system/index.ts";

export interface SetupStep {
	id: string;
	title: string;
	description: string;
	to: string;
	isDone: boolean;
}

export interface SetupProgress {
	steps: SetupStep[];
	doneCount: number;
	/** False until every answer is in, so steps don't flash as undone. */
	isLoaded: boolean;
}

/** First steps in the project that is open, for new accounts. */
export function useSetupProgress({ enabled = true } = {}): SetupProgress {
	const { projects, activeProject } = useActiveProject({ enabled });
	const projectId = activeProject?.id ?? "";
	const hasProject = !!activeProject;
	const health = useSystemHealth();

	const base = hasProject ? `/projects/${projectId}` : "/projects";
	const steps: SetupStep[] = [
		{
			id: "project",
			title: "Create a project",
			description: "Holds its own API keys, users and notifications.",
			to: "/projects",
			isDone: hasProject,
		},
		{
			id: "key",
			title: "Create an API key",
			description: "Your backend uses it to send notifications.",
			to: hasProject ? `${base}/api-keys` : base,
			isDone: (activeProject?.activeApiKeys ?? 0) > 0,
		},
		{
			id: "send",
			title: "Send your first notification",
			description: "From the console, or with one API call.",
			to: hasProject ? `${base}/notifications?compose=1` : base,
			isDone: !!activeProject?.lastNotificationAt,
		},
	];
	// On the hosted service the worker is ours to run, not the customer's.
	if (health.data?.edition === "self-hosted")
		steps.push({
			id: "worker",
			title: "Start the worker",
			description: "Delivers notifications live to open tabs.",
			to: "/system",
			isDone: health.data.worker.status === "ok",
		});

	return {
		steps,
		doneCount: steps.filter((s) => s.isDone).length,
		isLoaded: projects.isSuccess && health.isSuccess,
	};
}
