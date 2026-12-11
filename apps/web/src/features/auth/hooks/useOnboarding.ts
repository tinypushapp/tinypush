import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getOrganization, me } from "@tinypush/sdk";
import { useNavigate } from "react-router";
import { unwrap } from "../../../api.ts";
import { session } from "../../../session.ts";
import { authService, type OnboardingInput } from "../services/auth.service.ts";

export function useOnboarding() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const hasToken = !!session.get();

	const user = useQuery({
		queryKey: ["me"],
		queryFn: () => unwrap(me()),
		enabled: hasToken,
	});

	const org = useQuery({
		queryKey: ["organization"],
		queryFn: () => unwrap(getOrganization()),
		enabled: user.isSuccess,
	});

	const submit = useMutation({
		mutationFn: (body: OnboardingInput) => authService.completeOnboarding(body),
		onSuccess: (updatedUser) => {
			queryClient.setQueryData(["me"], updatedUser);
			void queryClient.invalidateQueries({ queryKey: ["organization"] });
			navigate("/home", { replace: true });
		},
	});

	function handleLogout() {
		session.clear();
		queryClient.clear();
		navigate("/login", { replace: true });
	}

	return {
		user,
		org,
		submit,
		handleLogout,
	};
}
