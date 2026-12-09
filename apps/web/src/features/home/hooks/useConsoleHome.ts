import { useQuery } from "@tanstack/react-query";
import { useSystemHealth } from "../../system/index.ts";
import { homeService } from "../services/home.service.ts";

export function useConsoleHome() {
	const user = useQuery({
		queryKey: ["me"],
		queryFn: () => homeService.getMe(),
	});
	const org = useQuery({
		queryKey: ["organization"],
		queryFn: () => homeService.getOrganization(),
		enabled: user.isSuccess,
	});
	const projects = useQuery({
		queryKey: ["projects"],
		queryFn: () => homeService.listProjects(),
		enabled: user.isSuccess,
	});
	const health = useSystemHealth();

	return { user, org, projects, health };
}
