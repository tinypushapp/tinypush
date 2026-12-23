import { useQuery } from "@tanstack/react-query";
import { homeService } from "../services/home.service.ts";

export function useConsoleHome() {
	const user = useQuery({
		queryKey: ["me"],
		queryFn: () => homeService.getMe(),
	});
	const org = useQuery({
		queryKey: ["organization"],
		queryFn: () => homeService.getOrganization(),
	});
	return { user, org };
}
